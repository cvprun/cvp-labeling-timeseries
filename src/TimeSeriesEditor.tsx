import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import EditorLockBanner from '@/components/EditorLockBanner';
import TimeSeriesChannelPanel from '@/components/TimeSeriesChannelPanel';
import TimeSeriesLabelPanel from '@/components/TimeSeriesLabelPanel';
import TimeSeriesOverlay, {type OverlayCreate} from '@/components/TimeSeriesOverlay';
import TimeSeriesOverview from '@/components/TimeSeriesOverview';
import TimeSeriesPlot, {type PlotChannel} from '@/components/TimeSeriesPlot';
import TimeSeriesStack from '@/components/TimeSeriesStack';
import TimeSeriesTable, {
  type TableSelection,
  type TimeSeriesTableHandle,
} from '@/components/TimeSeriesTable';
import TimeSeriesToolbar, {type TsSaveState} from '@/components/TimeSeriesToolbar';
import TimeSeriesTrackLanes from '@/components/TimeSeriesTrackLanes';
import TimeSeriesWindowDetail from '@/components/TimeSeriesWindowDetail';
import TimeSeriesWindowGrid from '@/components/TimeSeriesWindowGrid';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import {toolForShortcut} from '@/constants/tools';
import {
  TS_STACK_HEADER_W,
  TS_VIEW_MODES,
  TS_WINDOW_OPTIONS,
} from '@/constants/timeseries';
import {
  useAnnotations,
  useClasses,
  useFormatDateTime,
  useHostErrors,
  useIsDarkTheme,
  useReplaceAnnotations,
  useSample,
  useSiblingSamples,
  useTimeSeriesColumns,
  useUpdateSampleStatus,
  useWritable,
} from '@/host/hooks';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {downloadBlob} from '@/lib/download';
import {formatCount, formatDuration} from '@/lib/display-format';
import {timeSeriesMetaOf} from '@/lib/sample-meta';
import {channelColors} from '@/lib/colors';
import {lowerBound} from '@/lib/downsample';
import {formatValue} from '@/lib/format';
import {defaultWindowSize, windowKey, windowsOf} from '@/lib/geometry';
import {labelsFromAnnotations, type LabelListFilter} from '@/lib/labels';
import {labelsCovering, rowWindow, TABLE_CSV_MAX_ROWS, tableCsv} from '@/lib/table';
import {useTimeSeriesEditor, type TsLabel} from '@/store/timeseries-editor';
import type {AnnotationRow, SaveItem} from '@/types/annotation';
import type {TimeRangeGeometry, TimeSeriesEditorMode} from '@/types/timeseries';

function systemTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

const PAN_FRACTION = 0.1;
/** Windows listed at most (a longer series asks for a larger window). */
const MAX_WINDOWS = 20_000;
const WINDOW_PAGE_SIZE = 40;
type WindowFilter = 'all' | 'todo';
/** Edits are saved this long after the last change. */
const AUTOSAVE_MS = 800;

/** Server rows the time-series editor does not edit, kept as-is on save. */
function keptItems(rows: readonly AnnotationRow[]): SaveItem[] {
  return rows
    .filter(row => row.geometry_type !== 'time_range')
    .map(row => ({
      classId: row.class_id,
      geometryType: row.geometry_type,
      geometry: row.geometry,
      frameIndex: row.frame_index,
      trackId: row.track_id,
      isLocked: row.is_locked,
      isHidden: row.is_hidden,
    }));
}

export interface TimeSeriesEditorProps {
  sampleId: string;
  datasetId: string;
  /** 구간 라벨링(`ranges`)과 창 분류(`windows`). host 가 주소(`?mode=windows`)에 둔다. */
  mode: TimeSeriesEditorMode;
  onModeChange: (mode: TimeSeriesEditorMode) => void;
  /** 이전 · 다음 샘플로 간다. */
  onOpenSample: (sampleId: string) => void;
  /** 클래스 관리를 연다. 그릴 클래스가 없을 때 안내 단추로 쓴다. 없으면 단추를 그리지 않는다. */
  onOpenClasses?: () => void;
}

/**
 * 시계열 라벨링 에디터(A안 — 겹친 채널 + 구간 트랙). 라벨링 라우트가 시계열
 * 샘플일 때 이 편집기를 그린다 — docs/plans/time-series-dataset-roadmap.md §4.4.
 * 주소 · 제목 줄 · 불러오는 중 · 없는 샘플은 host 가 맡는다(docs/guides/editor-boundary.md).
 */
export default function TimeSeriesEditor({
  sampleId,
  datasetId,
  mode,
  onModeChange,
  onOpenSample,
  onOpenClasses,
}: TimeSeriesEditorProps) {
  const {writable, lockReason} = useWritable(datasetId);
  const {data: sample} = useSample(sampleId);
  const {data: siblings} = useSiblingSamples(sample?.dataset_id ?? undefined);
  const {data: classes = []} = useClasses(sample?.dataset_id);
  const {data: serverAnnotations} = useAnnotations(sampleId);
  const replaceMutation = useReplaceAnnotations();
  const updateStatusMutation = useUpdateSampleStatus(sampleId);
  const series = useTimeSeriesColumns(sample?.dataset_id, sampleId, sample?.updated_at);
  const {t} = useEditorI18n();
  const {saveErrorKind, errorText} = useHostErrors();
  const {formatDate, formatDateTime, formatClock, timezone} = useFormatDateTime();
  const dark = useIsDarkTheme();
  const timeZone = timezone || systemTimeZone();

  const editor = useTimeSeriesEditor();
  const meta = timeSeriesMetaOf(sample) ?? series.data?.meta ?? null;
  const columns = series.data?.columns ?? null;

  // A newly opened sample starts on its whole span with the server's labels.
  const [initFor, setInitFor] = useState<string | null>(null);
  useEffect(() => {
    if (!sampleId || !meta || !serverAnnotations || initFor === sampleId) return;
    editor.init({
      bounds: [meta.start_ms, Math.max(meta.end_ms, meta.start_ms + 1)],
      labels: labelsFromAnnotations(serverAnnotations),
    });
    setInitFor(sampleId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per sample
  }, [sampleId, meta, serverAnnotations, initFor]);

  const numericChannels = useMemo(
    () => (meta?.channels ?? []).filter(c => c.dtype !== 'str'),
    [meta]
  );
  const colors = useMemo(
    () => channelColors(numericChannels.map(c => c.name)),
    [numericChannels]
  );
  const plotChannels = useMemo<PlotChannel[]>(() => {
    if (!columns) return [];
    return numericChannels
      .filter(c => !editor.hidden[c.name])
      .map(c => ({
        name: c.name,
        color: colors[c.name],
        values: columns.channels[c.name] as Float64Array,
      }))
      .filter(c => c.values instanceof Float64Array);
  }, [columns, numericChannels, colors, editor.hidden]);

  const stackChannels = useMemo(
    () =>
      plotChannels.map(c => ({
        ...c,
        unit: numericChannels.find(n => n.name === c.name)?.unit,
      })),
    [plotChannels, numericChannels]
  );

  // Table columns: the shown numeric channels, then every string channel (the
  // channel panel lists numeric channels only, so strings cannot be hidden).
  const tableColumns = useMemo(() => {
    if (!columns) return [];
    const strings = (meta?.channels ?? [])
      .filter(c => c.dtype === 'str' && columns.channels[c.name])
      .map(c => ({name: c.name, unit: c.unit, values: columns.channels[c.name]}));
    return [...stackChannels, ...strings];
  }, [columns, meta, stackChannels]);

  const overviewChannel =
    numericChannels.find(c => c.role === 'target') ?? numericChannels[0] ?? null;

  // Sample navigation (same order as the gallery).
  const siblingIds = useMemo(() => siblings?.map(s => s.id) ?? [], [siblings]);
  const index = sampleId ? siblingIds.indexOf(sampleId) : -1;
  const goTo = useCallback(
    (id: string | undefined) => {
      if (id) onOpenSample(id);
    },
    [onOpenSample]
  );

  // Classes a range can be drawn with, and the one used for new ranges.
  const drawable = useMemo(
    () =>
      classes.filter(
        c => c.geometry_type === 'time_range' || c.geometry_type === 'any'
      ),
    [classes]
  );
  const activeClassId =
    drawable.find(c => c.id === editor.activeClassId)?.id ?? drawable[0]?.id ?? null;
  const [notice, setNotice] = useState<string | null>(null);
  const [listFilter, setListFilter] = useState<LabelListFilter>('all');

  // Window classification mode (C): `?mode=windows`, kept by the host.
  const setMode = onModeChange;
  const windowSize =
    editor.window?.size_ms ??
    defaultWindowSize(meta?.interval_ms ?? null, TS_WINDOW_OPTIONS);
  const windowStride = editor.window?.stride_ms ?? windowSize;
  const windows = useMemo(
    () => (meta ? windowsOf(meta, windowSize, windowStride).slice(0, MAX_WINDOWS) : []),
    [meta, windowSize, windowStride]
  );
  const windowLabels = useMemo(() => {
    const byKey = new Map<string, TsLabel>();
    for (const l of editor.labels) byKey.set(windowKey(l.geometry), l);
    return byKey;
  }, [editor.labels]);
  const gridWindows = useMemo(
    () =>
      windows.map((w, index) => {
        const label = windowLabels.get(windowKey(w));
        return {...w, index, classId: label?.classId ?? null};
      }),
    [windows, windowLabels]
  );
  const [windowFilter, setWindowFilter] = useState<WindowFilter>('all');
  const [windowPage, setWindowPage] = useState(0);
  const [selectedWindow, setSelectedWindow] = useState<number | null>(null);
  const filteredWindows = gridWindows.filter(w =>
    windowFilter === 'todo' ? w.classId === null : true
  );
  const selectWindow = (index: number) => {
    setSelectedWindow(index);
    const at = filteredWindows.findIndex(w => w.index === index);
    if (at >= 0) setWindowPage(Math.floor(at / WINDOW_PAGE_SIZE));
  };
  const assignWindow = (classId: string | null) => {
    if (selectedWindow === null) return;
    const w = windows[selectedWindow];
    if (!w) return;
    const label = windowLabels.get(windowKey(w));
    if (classId === null) {
      if (label) editor.removeLabels([label.id]);
    } else if (label) {
      editor.updateLabel(label.id, {classId});
    } else {
      editor.addLabel({classId, geometry: {...w, kind: 'window'}});
    }
    if (classId === null) return;
    // On to the next unlabeled window after this one.
    for (let step = 1; step < gridWindows.length; step++) {
      const next = gridWindows[(selectedWindow + step) % gridWindows.length];
      if (next.classId === null) {
        selectWindow(next.index);
        return;
      }
    }
  };
  const assignRef = useRef(assignWindow);
  assignRef.current = assignWindow;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const handleCreate = useCallback(
    (g: OverlayCreate, channel?: string) => {
      if (!activeClassId) {
        setNotice(t('annotate.ts.pickClassFirst'));
        return;
      }
      setNotice(null);
      const minLen = g.kind === 'range' ? (meta?.interval_ms ?? 1) : 0;
      const end = Math.max(g.end_ms, g.start_ms + minLen);
      editor.addLabel({
        classId: activeClassId,
        geometry: {
          start_ms: g.start_ms,
          end_ms: g.kind === 'event' ? g.start_ms : end,
          ...(g.kind === 'event' ? {kind: 'event' as const} : {}),
          ...(channel ? {channels: [channel]} : {}),
        },
      });
    },
    [activeClassId, editor, meta?.interval_ms, t]
  );

  // Table view: rows picked in the table become a label with a class key or the
  // selection bar's button (roadmap D4). The selection itself lives in the table.
  const tableRef = useRef<TimeSeriesTableHandle>(null);
  const tableSelectionRef = useRef<TableSelection | null>(null);
  const labelTableSelection = useCallback(
    (classId: string | null, geometry: TimeRangeGeometry) => {
      if (!classId) {
        setNotice(t('annotate.ts.pickClassFirst'));
        return;
      }
      setNotice(null);
      editor.addLabel({classId, geometry});
      tableRef.current?.clearSelection();
    },
    [editor, t]
  );
  const labelTableSelectionRef = useRef(labelTableSelection);
  labelTableSelectionRef.current = labelTableSelection;

  const handleChange = useCallback(
    (id: string, next: {start_ms: number; end_ms: number}) => {
      const label = useTimeSeriesEditor.getState().labels.find(l => l.id === id);
      if (label) editor.updateLabel(id, {geometry: {...label.geometry, ...next}});
    },
    [editor]
  );

  // Saving: every time_range label replaces the sample's ranges; rows of other
  // geometries (e.g. a whole-sample classification) are sent back unchanged.
  const [saveState, setSaveState] = useState<TsSaveState>('clean');
  const serverRef = useRef(serverAnnotations);
  serverRef.current = serverAnnotations;
  const saving = useRef(false);
  const save = useCallback(async () => {
    const state = useTimeSeriesEditor.getState();
    // 잠긴 데이터셋은 Worker 가 423 으로 거절한다. 편집기 위의 띠가 까닭을 알린다.
    if (!sampleId || !writable || !state.dirty || saving.current) return;
    saving.current = true;
    const snapshot = state.labels;
    const items: SaveItem[] = [
      ...keptItems(serverRef.current ?? []),
      ...snapshot.map(l => ({
        classId: l.classId,
        geometryType: 'time_range' as const,
        geometry: l.geometry,
        isLocked: l.isLocked,
        isHidden: l.isHidden,
      })),
    ];
    setSaveState('saving');
    try {
      await replaceMutation.mutateAsync({sampleId, items});
      // Edits made while the request ran stay dirty for the next save.
      if (useTimeSeriesEditor.getState().labels === snapshot) {
        useTimeSeriesEditor.getState().markSaved();
        setSaveState('saved');
      } else {
        setSaveState('dirty');
      }
      // `sampleStatus` 묶음이 없으면 아무것도 하지 않는 변경이다(host/hooks.ts).
      if (sample?.status === 'unlabeled' && snapshot.length > 0) {
        updateStatusMutation.mutate({status: 'in_progress'});
      }
    } catch (err) {
      setSaveState(saveErrorKind(err) === 'conflict' ? 'conflict' : 'failed');
    } finally {
      saving.current = false;
    }
  }, [
    sampleId,
    writable,
    replaceMutation,
    sample?.status,
    updateStatusMutation,
    saveErrorKind,
  ]);

  useEffect(() => {
    if (!editor.dirty) return;
    setSaveState(prev => (prev === 'saving' ? prev : 'dirty'));
    const timer = window.setTimeout(() => void save(), AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
  }, [editor.labels, editor.dirty, save]);

  // The plot box mounts only once the series is loaded, so it is tracked
  // through a callback ref rather than a mount-time ref.
  const [plotBox, setPlotBox] = useState<HTMLDivElement | null>(null);
  const [plotHeight, setPlotHeight] = useState(0);
  const [overlaySize, setOverlaySize] = useState<{
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const updateArea = useCallback(
    (area: {left: number; width: number; height: number}) => {
      setOverlaySize(prev =>
        prev &&
        prev.left === area.left &&
        prev.width === area.width &&
        prev.height === area.height
          ? prev
          : {left: area.left, width: area.width, height: area.height}
      );
    },
    []
  );
  const formatTick = useCallback(
    (ms: number, dayStart: boolean) =>
      dayStart ? formatDate(ms) : formatClock(ms, {showSeconds: ms % 60_000 !== 0}),
    [formatDate, formatClock]
  );
  // Table rows: the user's date and clock, with milliseconds for sub-second data.
  const subSecond = meta?.interval_ms != null && meta.interval_ms < 1000;
  const formatRowTime = useCallback(
    (ms: number) =>
      `${formatDate(ms)} ${formatClock(ms, subSecond ? {fractionalDigits: 3} : undefined)}`,
    [formatDate, formatClock, subSecond]
  );

  // CSV of the visible range with the table's columns (roadmap D6).
  const csvRows =
    columns && editor.range
      ? (() => {
          const w = rowWindow(columns.ts, editor.range);
          return w.end - w.start;
        })()
      : 0;
  const downloadCsv = () => {
    const range = editor.range;
    if (!columns || !range || !meta) return;
    const {start, end} = rowWindow(columns.ts, range);
    const nameOf = new Map(classes.map(c => [c.id, c.name]));
    const index = labelsCovering(editor.labels, range[0], range[1]);
    const csv = tableCsv({
      ts: columns.ts,
      start,
      end,
      channels: tableColumns,
      labelNames: i =>
        index
          .at(columns.ts[i])
          .map(k => nameOf.get(editor.labels[k].classId) ?? editor.labels[k].classId),
    });
    // File name timestamp: an ISO date, not a display string (datetime rule exception).
    const day = new Date(range[0]).toISOString().slice(0, 10);
    downloadBlob(new Blob([csv], {type: 'text/csv'}), `${meta.series_id}-${day}.csv`);
  };

  // The plot area moves when the view mode changes; measure it again.
  useEffect(() => setOverlaySize(null), [editor.viewMode]);
  useLayoutEffect(() => {
    if (!plotBox) return;
    const measure = () => setPlotHeight(plotBox.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(plotBox);
    return () => observer.disconnect();
  }, [plotBox]);

  const classesRef = useRef(drawable);
  classesRef.current = drawable;

  // Keyboard: tool letters, class digits, edit keys, Home, ←/→, PageUp/PageDown.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
      ) {
        return;
      }
      const state = useTimeSeriesEditor.getState();
      const range = state.range;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
        return;
      }
      if (
        mod &&
        (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))
      ) {
        e.preventDefault();
        state.redo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        state.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        state.select(state.labels.filter(l => !l.isHidden).map(l => l.id));
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        state.removeLabels(state.selectedIds);
        return;
      }
      if (e.key === 'Escape') {
        state.select([]);
        return;
      }
      if (!mod && !e.altKey && /^[0-9]$/.test(e.key)) {
        const target = classesRef.current.find(c => c.hotkey === e.key);
        if (!target) return;
        e.preventDefault();
        const tableSelection = tableSelectionRef.current;
        if (modeRef.current === 'windows') {
          assignRef.current(target.id);
        } else if (state.viewMode === 'table' && tableSelection) {
          labelTableSelectionRef.current(target.id, tableSelection.geometry);
        } else if (state.selectedIds.length > 0) {
          for (const id of state.selectedIds)
            state.updateLabel(id, {classId: target.id});
        } else {
          state.setActiveClass(target.id);
        }
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        state.resetView();
      } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && range) {
        e.preventDefault();
        const step = (range[1] - range[0]) * PAN_FRACTION;
        state.panBy(e.key === 'ArrowLeft' ? -step : step);
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        goTo(siblingIds[index - 1]);
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        goTo(siblingIds[index + 1]);
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
        if (e.shiftKey && e.key.toLowerCase() === 'v') {
          const at = TS_VIEW_MODES.indexOf(state.viewMode);
          state.setViewMode(TS_VIEW_MODES[(at + 1) % TS_VIEW_MODES.length]);
          return;
        }
        const tool = toolForShortcut(e.key);
        // The table selects rows; the chart drawing tools do not apply there.
        if (tool && (state.viewMode !== 'table' || tool === 'select'))
          state.setTool(tool);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goTo, siblingIds, index, save]);

  const focusLabel = (id: string) => {
    const l = editor.labels.find(x => x.id === id);
    if (!l) return;
    editor.select([id]);
    const [from, to] = editor.range ?? [l.geometry.start_ms, l.geometry.end_ms];
    // Keep the view if the label is already in it; otherwise center on it.
    if (l.geometry.start_ms >= from && l.geometry.end_ms <= to) return;
    const span = Math.max(to - from, (l.geometry.end_ms - l.geometry.start_ms) * 3);
    const mid = (l.geometry.start_ms + l.geometry.end_ms) / 2;
    editor.setRange(mid - span / 2, mid + span / 2);
  };

  let body: React.ReactNode;
  if (series.isError) {
    body = (
      <p role="alert" className="m-auto text-sm">
        {t('annotate.ts.loadFailed', {reason: errorText(series.error)})}
      </p>
    );
  } else if (!columns || !editor.range || initFor !== sampleId) {
    body = (
      <p className="m-auto text-sm text-muted-foreground">{t('annotate.ts.loading')}</p>
    );
  } else if (!meta) {
    body = (
      <p className="m-auto max-w-md text-center text-sm">{t('annotate.ts.noMeta')}</p>
    );
  } else if (mode === 'windows') {
    const gridChannels = plotChannels.map(c => ({
      name: c.name,
      color: c.color,
      values: c.values,
    }));
    const current =
      selectedWindow === null ? null : (gridWindows[selectedWindow] ?? null);
    const formatWindow = (a: number, b: number) =>
      `${formatDateTime(a)} – ${formatClock(b, {showSeconds: false})}`;
    body = (
      <div className="flex min-h-0 flex-1">
        <section className="flex min-w-0 flex-1 flex-col p-3">
          <TimeSeriesWindowGrid
            ts={columns.ts}
            channels={gridChannels}
            windows={filteredWindows}
            classes={classes.map(c => ({id: c.id, name: c.name, color: c.color}))}
            selectedIndex={selectedWindow}
            page={windowPage}
            pageSize={WINDOW_PAGE_SIZE}
            formatWindow={formatWindow}
            onSelect={selectWindow}
            onPageChange={setWindowPage}
          />
        </section>
        <aside className="w-80 shrink-0 border-l bg-card">
          <TimeSeriesWindowDetail
            ts={columns.ts}
            channels={gridChannels}
            window={current}
            title={current ? formatWindow(current.start_ms, current.end_ms) : undefined}
            position={
              current
                ? t('annotate.ts.windows.position', {
                    n: current.index + 1,
                    total: windows.length,
                  })
                : undefined
            }
            classes={drawable.map(c => ({
              id: c.id,
              name: c.name,
              color: c.color,
              hotkey: c.hotkey,
            }))}
            onAssign={assignWindow}
          />
        </aside>
      </div>
    );
  } else {
    const cursorIndex =
      editor.cursorMs === null
        ? -1
        : Math.min(columns.ts.length - 1, lowerBound(columns.ts, editor.cursorMs));
    const cursorValues: Record<string, string> = {};
    if (cursorIndex >= 0) {
      for (const c of numericChannels) {
        const values = columns.channels[c.name] as Float64Array | undefined;
        if (values) cursorValues[c.name] = formatValue(values[cursorIndex]);
      }
    }
    const facts = [
      {
        label: t('annotate.ts.fact.interval'),
        value: meta.interval_ms
          ? `${formatDuration(meta.interval_ms)}${meta.regular ? '' : ` · ${t('annotate.ts.fact.irregular')}`}`
          : t('annotate.ts.fact.irregular'),
      },
      {label: t('annotate.ts.fact.rows'), value: formatCount(meta.rows)},
      {
        label: t('annotate.ts.fact.span'),
        value: formatDuration(meta.end_ms - meta.start_ms),
      },
      {
        label: t('annotate.ts.fact.missing'),
        value: formatCount(meta.channels.reduce((sum, c) => sum + (c.nulls ?? 0), 0)),
      },
    ];
    const classOptions = classes.map(c => ({id: c.id, name: c.name, color: c.color}));
    const selectedLabel =
      editor.selectedIds.length === 1
        ? (editor.labels.find(l => l.id === editor.selectedIds[0]) ?? null)
        : null;
    const colorOfClass = new Map(classOptions.map(c => [c.id, c.color]));
    const range = editor.range;
    body = (
      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-56 shrink-0 border-r bg-card md:flex">
          <TimeSeriesChannelPanel
            channels={numericChannels}
            colors={colors}
            hidden={editor.hidden}
            cursorValues={cursorValues}
            facts={facts}
            onToggle={editor.toggleChannel}
            className="w-full"
          />
        </aside>
        <section className="flex min-w-0 flex-1 flex-col gap-2 p-2">
          <div
            className="min-h-0 flex-1 overflow-hidden rounded-md border bg-card"
            ref={setPlotBox}
          >
            {plotHeight > 0 && editor.viewMode === 'stack' && (
              <TimeSeriesStack
                ts={columns.ts}
                channels={stackChannels}
                range={range}
                bounds={editor.bounds ?? undefined}
                height={plotHeight - 2}
                timeZone={timeZone}
                formatTick={formatTick}
                dark={dark}
                tool={editor.tool}
                labels={editor.labels}
                classes={classOptions}
                selectedIds={editor.selectedIds}
                cursorMs={editor.cursorMs}
                cursorLabel={
                  editor.cursorMs === null ? undefined : formatDateTime(editor.cursorMs)
                }
                area={overlaySize}
                onArea={updateArea}
                onCursor={editor.setCursor}
                onCreate={handleCreate}
                onChange={handleChange}
                onSelect={(id, mode) =>
                  editor.select(id ? [id] : [], id ? mode : 'replace')
                }
                onZoomRange={editor.setRange}
                onResetView={editor.resetView}
                onZoom={editor.zoomAt}
                onPan={editor.panBy}
                onHideChannel={editor.toggleChannel}
              />
            )}
            {plotHeight > 0 && editor.viewMode === 'overlay' && (
              <TimeSeriesPlot
                ts={columns.ts}
                channels={plotChannels}
                range={range}
                height={Math.max(160, plotHeight - 2)}
                normalize={editor.normalize}
                timeZone={timeZone}
                dark={dark}
                ariaLabel={t('annotate.ts.chart')}
                formatTick={formatTick}
                onZoom={editor.zoomAt}
                onPan={editor.panBy}
                onArea={updateArea}
              >
                {overlaySize && (
                  <TimeSeriesOverlay
                    width={overlaySize.width}
                    height={overlaySize.height}
                    range={range}
                    bounds={editor.bounds ?? undefined}
                    tool={editor.tool}
                    labels={editor.labels}
                    classes={classOptions}
                    selectedIds={editor.selectedIds}
                    cursorMs={editor.cursorMs}
                    cursorLabel={
                      editor.cursorMs === null
                        ? undefined
                        : formatDateTime(editor.cursorMs)
                    }
                    onCursor={editor.setCursor}
                    onCreate={handleCreate}
                    onChange={handleChange}
                    onSelect={(id, mode) =>
                      editor.select(id ? [id] : [], id ? mode : 'replace')
                    }
                    onZoomRange={editor.setRange}
                    onResetView={editor.resetView}
                  />
                )}
              </TimeSeriesPlot>
            )}
            {editor.viewMode === 'table' && (
              <TimeSeriesTable
                ts={columns.ts}
                columns={tableColumns}
                range={range}
                labels={editor.labels}
                classes={classOptions}
                cursorMs={editor.cursorMs}
                formatTime={formatRowTime}
                onCursor={editor.setCursor}
                ref={tableRef}
                activeClass={drawable.find(c => c.id === activeClassId) ?? null}
                onSelectionChange={selection => {
                  tableSelectionRef.current = selection;
                }}
                onCreateLabel={geometry => labelTableSelection(activeClassId, geometry)}
              />
            )}
          </div>
          {overlaySize && (
            <div className="shrink-0 rounded-md border bg-card">
              <TimeSeriesTrackLanes
                left={
                  overlaySize.left +
                  (editor.viewMode === 'stack' ? TS_STACK_HEADER_W : 0)
                }
                width={overlaySize.width}
                range={range}
                classes={classOptions}
                labels={editor.labels}
                selectedIds={editor.selectedIds}
                cursorMs={editor.cursorMs}
                onSelect={(id, mode) => editor.select([id], mode)}
              />
            </div>
          )}
          <div className="rounded-md border bg-card px-1">
            <TimeSeriesOverview
              ts={columns.ts}
              values={
                overviewChannel
                  ? (columns.channels[overviewChannel.name] as Float64Array)
                  : undefined
              }
              bounds={editor.bounds}
              range={range}
              label={t('annotate.ts.overview')}
              bands={editor.labels
                .filter(l => !l.isHidden)
                .map(l => ({
                  start_ms: l.geometry.start_ms,
                  end_ms: l.geometry.end_ms,
                  color: colorOfClass.get(l.classId) ?? '#888888',
                }))}
              onRangeChange={editor.setRange}
            />
          </div>
        </section>
        <aside className="hidden w-72 shrink-0 border-l bg-card lg:flex">
          <TimeSeriesLabelPanel
            className="w-full"
            classes={drawable.map(c => ({
              id: c.id,
              name: c.name,
              color: c.color,
              hotkey: c.hotkey,
            }))}
            labels={editor.labels}
            activeClassId={activeClassId}
            selected={selectedLabel}
            selectedCount={editor.selectedIds.length}
            channels={numericChannels.map(c => c.name)}
            formatTime={formatDateTime}
            formatSpan={formatDuration}
            onOpenClasses={onOpenClasses}
            onActiveClassChange={editor.setActiveClass}
            onClassChange={classId => {
              if (selectedLabel) editor.updateLabel(selectedLabel.id, {classId});
            }}
            onChannelsChange={channelsNext => {
              if (!selectedLabel) return;
              const {channels: _drop, ...rest} = selectedLabel.geometry;
              editor.updateLabel(selectedLabel.id, {
                geometry: channelsNext ? {...rest, channels: channelsNext} : rest,
              });
            }}
            onDelete={() => editor.removeLabels(editor.selectedIds)}
            listFilter={listFilter}
            selectedIds={editor.selectedIds}
            onListFilterChange={setListFilter}
            onFocusLabel={focusLabel}
          />
        </aside>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-0 w-full flex-1 flex-col overflow-hidden border-t bg-background"
      data-testid="ts-annotate-root"
    >
      <EditorLockBanner reason={lockReason} />
      <TimeSeriesToolbar
        tool={editor.tool}
        viewMode={editor.viewMode}
        normalize={editor.normalize}
        rangeLabel={
          editor.range
            ? t('annotate.ts.range', {
                from: formatDateTime(editor.range[0]),
                to: formatDateTime(editor.range[1]),
              })
            : undefined
        }
        position={index >= 0 ? `${index + 1} / ${siblingIds.length}` : undefined}
        saveState={saveState}
        canUndo={editor.past.length > 0}
        canRedo={editor.future.length > 0}
        onUndo={editor.undo}
        onRedo={editor.redo}
        onSave={() => void save()}
        hasPrevious={index > 0}
        hasNext={index >= 0 && index < siblingIds.length - 1}
        onToolChange={editor.setTool}
        onViewModeChange={editor.setViewMode}
        onNormalizeChange={editor.setNormalize}
        onPrevious={() => goTo(siblingIds[index - 1])}
        onNext={() => goTo(siblingIds[index + 1])}
        onDownloadCsv={
          mode === 'ranges' && editor.viewMode === 'table' ? downloadCsv : undefined
        }
        csvDisabledReason={
          csvRows > TABLE_CSV_MAX_ROWS
            ? t('annotate.ts.table.csvTooMany', {
                max: formatCount(TABLE_CSV_MAX_ROWS),
              })
            : undefined
        }
      >
        <div
          role="radiogroup"
          aria-label={t('annotate.ts.mode.label')}
          className="flex gap-0.5 rounded-md bg-muted p-0.5"
        >
          {(['ranges', 'windows'] as const).map(m => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={
                mode === m
                  ? 'h-7 rounded bg-background px-2.5 text-xs shadow-sm'
                  : 'h-7 rounded px-2.5 text-xs text-muted-foreground hover:text-foreground'
              }
            >
              {t(`annotate.ts.mode.${m}`)}
            </button>
          ))}
        </div>
        {mode === 'windows' && (
          <>
            <Select
              value={String(windowSize)}
              onValueChange={v =>
                editor.setWindow({size_ms: Number(v), stride_ms: Number(v)})
              }
            >
              <SelectTrigger
                className="h-8 w-28"
                aria-label={t('annotate.ts.windows.size')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TS_WINDOW_OPTIONS.map(o => (
                  <SelectItem key={o} value={String(o)}>
                    {formatDuration(o)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={String(windowStride)}
              onValueChange={v =>
                editor.setWindow({size_ms: windowSize, stride_ms: Number(v)})
              }
            >
              <SelectTrigger
                className="h-8 w-28"
                aria-label={t('annotate.ts.windows.stride')}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TS_WINDOW_OPTIONS.filter(o => o <= windowSize).map(o => (
                  <SelectItem key={o} value={String(o)}>
                    {formatDuration(o)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div
              role="radiogroup"
              aria-label={t('annotate.ts.windows.title')}
              className="flex gap-0.5 rounded-md bg-muted p-0.5"
            >
              {(
                [
                  ['all', 'annotate.ts.windows.filterAll', gridWindows.length],
                  [
                    'todo',
                    'annotate.ts.windows.filterTodo',
                    gridWindows.filter(w => w.classId === null).length,
                  ],
                ] as const
              ).map(([key, labelKey, count]) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={windowFilter === key}
                  onClick={() => {
                    setWindowFilter(key);
                    setWindowPage(0);
                  }}
                  className={
                    windowFilter === key
                      ? 'h-7 rounded bg-background px-2 text-xs shadow-sm'
                      : 'h-7 rounded px-2 text-xs text-muted-foreground hover:text-foreground'
                  }
                >
                  {t(labelKey, {count})}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">
              {t('annotate.ts.windows.progress', {
                done: gridWindows.filter(w => w.classId !== null).length,
                total: gridWindows.length,
              })}
            </span>
          </>
        )}
      </TimeSeriesToolbar>
      {notice && (
        <p role="alert" className="border-b bg-amber-500/10 px-3 py-1.5 text-xs">
          {notice}
        </p>
      )}
      {body}
    </div>
  );
}
