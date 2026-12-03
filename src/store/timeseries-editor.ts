/**
 * State of the time-series labeling editor: the visible time range, the
 * cursor, per-channel visibility, the view mode (overlay / stack / table), the
 * `time_range` labels being edited with undo/redo.
 * Preferences that belong to the viewer (view mode, normalize, window size)
 * persist in localStorage under `cvp.annotate.ts.*` (roadmap D12).
 * Design: docs/plans/time-series-dataset-roadmap.md §4.4.
 */
import {create} from 'zustand';

import {TS_STORAGE_PREFIX, TS_VIEW_MODES} from '@/constants/timeseries';
import type {
  TimeRangeGeometry,
  TimeSeriesEditorMode,
  TimeSeriesViewMode,
} from '@/types/timeseries';

export type TsTool = 'select' | 'range' | 'event' | 'time-zoom';

/** One `time_range` annotation while it is edited. */
export interface TsLabel {
  /** Local id; equals the server id for loaded rows. */
  id: string;
  classId: string;
  geometry: TimeRangeGeometry;
  isLocked: boolean;
  isHidden: boolean;
}

export interface TsWindowSpec {
  size_ms: number;
  stride_ms: number;
}

export type TsSelectMode = 'replace' | 'add' | 'toggle';

interface Prefs {
  viewMode: TimeSeriesViewMode;
  normalize: boolean;
}

const HISTORY_LIMIT = 100;
/** The view never narrows below this many ms. */
export const TS_MIN_SPAN_MS = 1000;

function readPref<T>(key: string, fallback: T, valid: (v: unknown) => v is T): T {
  try {
    const raw = window.localStorage.getItem(TS_STORAGE_PREFIX + key);
    if (raw === null) return fallback;
    const value = JSON.parse(raw) as unknown;
    return valid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function writePref(key: string, value: unknown) {
  try {
    window.localStorage.setItem(TS_STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // Private mode or a full quota — preferences are a convenience only.
  }
}

function loadPrefs(): Prefs {
  return {
    viewMode: readPref<TimeSeriesViewMode>(
      'viewMode',
      'overlay',
      (v): v is TimeSeriesViewMode => TS_VIEW_MODES.includes(v as TimeSeriesViewMode)
    ),
    normalize: readPref<boolean>(
      'normalize',
      true,
      (v): v is boolean => typeof v === 'boolean'
    ),
  };
}

let localSeq = 0;
/** Id for a label created in this session (server rows keep theirs). */
export function newLabelId(): string {
  localSeq += 1;
  return `local-${Date.now().toString(36)}-${localSeq}`;
}

export interface TimeSeriesEditorState extends Prefs {
  tool: TsTool;
  mode: TimeSeriesEditorMode;
  /** Whole series span; the view is clamped into it. */
  bounds: [number, number] | null;
  /** Visible range. */
  range: [number, number] | null;
  cursorMs: number | null;
  hidden: Record<string, boolean>;
  labels: TsLabel[];
  selectedIds: string[];
  activeClassId: string | null;
  dirty: boolean;
  past: TsLabel[][];
  future: TsLabel[][];
  window: TsWindowSpec | null;

  /** Resets everything for a newly opened sample. */
  init(input: {bounds: [number, number]; labels: TsLabel[]}): void;
  /** Replaces labels from the server without touching the view (no history). */
  loadLabels(labels: TsLabel[]): void;
  setTool(tool: TsTool): void;
  setMode(mode: TimeSeriesEditorMode): void;
  setViewMode(mode: TimeSeriesViewMode): void;
  setNormalize(on: boolean): void;
  setRange(from: number, to: number): void;
  zoomAt(ms: number, factor: number): void;
  panBy(deltaMs: number): void;
  resetView(): void;
  setCursor(ms: number | null): void;
  toggleChannel(name: string): void;
  setActiveClass(classId: string | null): void;
  select(ids: readonly string[], mode?: TsSelectMode): void;
  addLabel(
    label: Omit<TsLabel, 'id' | 'isLocked' | 'isHidden'> & Partial<TsLabel>
  ): string;
  updateLabel(
    id: string,
    patch: Partial<Pick<TsLabel, 'classId' | 'geometry' | 'isHidden'>>
  ): void;
  removeLabels(ids: readonly string[]): void;
  undo(): void;
  redo(): void;
  markSaved(): void;
  setWindow(window: TsWindowSpec | null): void;
}

function clampRange(
  bounds: [number, number] | null,
  from: number,
  to: number
): [number, number] {
  if (!bounds) return [from, to];
  const [lo, hi] = bounds;
  const full = Math.max(TS_MIN_SPAN_MS, hi - lo);
  let span = Math.min(full, Math.max(TS_MIN_SPAN_MS, to - from));
  if (hi - lo < TS_MIN_SPAN_MS) span = full;
  let start = from;
  if (start < lo) start = lo;
  if (start + span > lo + full) start = lo + full - span;
  return [start, start + span];
}

export const useTimeSeriesEditor = create<TimeSeriesEditorState>((set, get) => {
  const commit = (labels: TsLabel[]) => {
    const {labels: prev, past} = get();
    set({
      labels,
      past: [...past, prev].slice(-HISTORY_LIMIT),
      future: [],
      dirty: true,
    });
  };

  return {
    ...loadPrefs(),
    tool: 'select',
    mode: 'ranges',
    bounds: null,
    range: null,
    cursorMs: null,
    hidden: {},
    labels: [],
    selectedIds: [],
    activeClassId: null,
    dirty: false,
    past: [],
    future: [],
    window: null,

    init: ({bounds, labels}) =>
      set({
        bounds,
        range: [bounds[0], Math.max(bounds[1], bounds[0] + TS_MIN_SPAN_MS)],
        cursorMs: null,
        hidden: {},
        labels,
        selectedIds: [],
        dirty: false,
        past: [],
        future: [],
        tool: 'select',
      }),
    loadLabels: labels => set({labels, dirty: false, past: [], future: []}),
    setTool: tool => set({tool}),
    setMode: mode => set({mode, selectedIds: []}),
    setViewMode: viewMode => {
      writePref('viewMode', viewMode);
      set({viewMode});
    },
    setNormalize: normalize => {
      writePref('normalize', normalize);
      set({normalize});
    },
    setRange: (from, to) => set({range: clampRange(get().bounds, from, to)}),
    zoomAt: (ms, factor) => {
      const range = get().range;
      if (!range) return;
      const [from, to] = range;
      const nextSpan = (to - from) * factor;
      const ratio = (ms - from) / Math.max(1, to - from);
      const start = ms - ratio * nextSpan;
      set({range: clampRange(get().bounds, start, start + nextSpan)});
    },
    panBy: deltaMs => {
      const range = get().range;
      if (!range) return;
      set({range: clampRange(get().bounds, range[0] + deltaMs, range[1] + deltaMs)});
    },
    resetView: () => {
      const bounds = get().bounds;
      if (bounds) set({range: clampRange(bounds, bounds[0], bounds[1])});
    },
    setCursor: cursorMs => set({cursorMs}),
    toggleChannel: name =>
      set({hidden: {...get().hidden, [name]: !get().hidden[name]}}),
    setActiveClass: activeClassId => set({activeClassId}),
    select: (ids, mode = 'replace') => {
      const current = get().selectedIds;
      if (mode === 'replace') {
        set({selectedIds: [...ids]});
      } else if (mode === 'add') {
        set({selectedIds: [...new Set([...current, ...ids])]});
      } else {
        const next = new Set(current);
        for (const id of ids) {
          if (next.has(id)) next.delete(id);
          else next.add(id);
        }
        set({selectedIds: [...next]});
      }
    },
    addLabel: label => {
      const id = label.id ?? newLabelId();
      commit([
        ...get().labels,
        {
          id,
          classId: label.classId,
          geometry: label.geometry,
          isLocked: label.isLocked ?? false,
          isHidden: label.isHidden ?? false,
        },
      ]);
      set({selectedIds: [id]});
      return id;
    },
    updateLabel: (id, patch) => {
      const labels = get().labels;
      const target = labels.find(l => l.id === id);
      if (!target || target.isLocked) return;
      commit(labels.map(l => (l.id === id ? {...l, ...patch} : l)));
    },
    removeLabels: ids => {
      if (ids.length === 0) return;
      const drop = new Set(ids);
      const labels = get().labels;
      if (!labels.some(l => drop.has(l.id) && !l.isLocked)) return;
      commit(labels.filter(l => !drop.has(l.id) || l.isLocked));
      set({selectedIds: get().selectedIds.filter(id => !drop.has(id))});
    },
    undo: () => {
      const {past, labels, future} = get();
      const prev = past[past.length - 1];
      if (!prev) return;
      set({
        labels: prev,
        past: past.slice(0, -1),
        future: [labels, ...future],
        dirty: true,
      });
    },
    redo: () => {
      const {past, labels, future} = get();
      const next = future[0];
      if (!next) return;
      set({
        labels: next,
        past: [...past, labels],
        future: future.slice(1),
        dirty: true,
      });
    },
    markSaved: () => set({dirty: false}),
    setWindow: window => set({window}),
  };
});
