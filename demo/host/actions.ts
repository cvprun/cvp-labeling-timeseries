/**
 * 스토어를 바꾸는 동작. 모두 `(store, …) => 결과` 꼴의 순수한 함수라 시험이 스토어를 따로 만들어 부른다.
 */
import type {AnnotationRow, SaveItem, TsClass} from '@cvprun/labeling-timeseries';

import type {ParsedCvp} from '~/cvp/parse';
import type {IntakeSeries} from '~/intake/timeseries';
import {DATASET_ID, EMPTY_STATE, type DemoState, type Store} from '~/host/store';

type DemoStore = Store<DemoState>;

function newId(): string {
  return crypto.randomUUID();
}

/** 지금 시각(ISO). `updated_at` 이 늘 앞으로 가도록 같은 밀리초면 1 ms 를 더한다. */
let lastStamp = 0;
function stamp(): string {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return new Date(lastStamp).toISOString();
}

export interface AddSeriesResult {
  added: number;
  /** 같은 이름의 샘플이 이미 있어 건너뛴 시리즈. */
  duplicates: string[];
}

/** 읽은 시리즈를 샘플로 더한다. 같은 이름은 건너뛴다. 처음 더하면 첫 샘플을 연다. */
export function addSeries(
  store: DemoStore,
  series: readonly IntakeSeries[]
): AddSeriesResult {
  const result: AddSeriesResult = {added: 0, duplicates: []};
  store.setState(state => {
    const names = new Set(state.samples.map(s => s.name.toLowerCase()));
    const samples = [...state.samples];
    const columns = {...state.columns};
    for (const s of series) {
      const key = s.name.toLowerCase();
      if (names.has(key)) {
        result.duplicates.push(s.name);
        continue;
      }
      names.add(key);
      const id = newId();
      samples.push({
        id,
        dataset_id: DATASET_ID,
        name: s.name,
        status: 'unlabeled',
        metadata: {ts: s.meta, source_file: s.file},
        updated_at: stamp(),
      });
      columns[id] = s.columns;
      result.added++;
    }
    if (result.added === 0) return state;
    return {
      ...state,
      samples,
      columns,
      openSampleId: state.openSampleId ?? samples[0]?.id ?? null,
    };
  });
  return result;
}

export function openSample(store: DemoStore, sampleId: string) {
  store.setState(state =>
    state.openSampleId === sampleId || !state.samples.some(s => s.id === sampleId)
      ? state
      : {...state, openSampleId: sampleId}
  );
}

function rowFromItem(item: SaveItem): AnnotationRow {
  return {
    id: newId(),
    class_id: item.classId,
    geometry_type: item.geometryType,
    geometry: item.geometry,
    frame_index: item.frameIndex ?? null,
    track_id: item.trackId ?? null,
    is_locked: item.isLocked ?? false,
    is_hidden: item.isHidden ?? false,
  };
}

/** 샘플의 어노테이션을 통째로 바꾸고 `updated_at` 을 올린다(편집기의 저장). */
export function replaceAnnotations(
  store: DemoStore,
  sampleId: string,
  items: readonly SaveItem[]
): AnnotationRow[] {
  const rows = items.map(rowFromItem);
  store.setState(state => {
    if (!state.samples.some(s => s.id === sampleId)) {
      throw new Error(`없는 샘플: ${sampleId}`);
    }
    return {
      ...state,
      annotations: {...state.annotations, [sampleId]: rows},
      samples: state.samples.map(s =>
        s.id === sampleId ? {...s, updated_at: stamp()} : s
      ),
      dirtySinceExport: true,
    };
  });
  return rows;
}

/** 클래스의 기본 색. 더할 때마다 차례로 쓴다. */
export const CLASS_COLORS = [
  '#e5484d',
  '#3e63dd',
  '#30a46c',
  '#f76b15',
  '#8e4ec6',
  '#12a594',
  '#d6409f',
  '#ffc53d',
] as const;

export interface ClassInput {
  name: string;
  color: string;
}

export type ClassError = 'emptyName' | 'duplicateName' | 'inUse';

function nameTaken(classes: readonly TsClass[], name: string, except?: string) {
  const key = name.trim().toLowerCase();
  return classes.some(c => c.id !== except && c.name.trim().toLowerCase() === key);
}

/** 다음 단축키(1 … 9). 다 쓰면 없다. */
function nextHotkey(classes: readonly TsClass[]): string | null {
  for (let n = 1; n <= 9; n++) {
    if (!classes.some(c => c.hotkey === String(n))) return String(n);
  }
  return null;
}

export function addClass(store: DemoStore, input: ClassInput): TsClass | ClassError {
  const name = input.name.trim();
  if (!name) return 'emptyName';
  const state = store.getState();
  if (nameTaken(state.classes, name)) return 'duplicateName';
  const cls: TsClass = {
    id: newId(),
    name,
    color: input.color,
    geometry_type: 'time_range',
    hotkey: nextHotkey(state.classes),
  };
  store.setState(s => ({...s, classes: [...s.classes, cls], dirtySinceExport: true}));
  return cls;
}

export function updateClass(
  store: DemoStore,
  classId: string,
  input: ClassInput
): ClassError | null {
  const name = input.name.trim();
  if (!name) return 'emptyName';
  if (nameTaken(store.getState().classes, name, classId)) return 'duplicateName';
  store.setState(s => ({
    ...s,
    classes: s.classes.map(c =>
      c.id === classId ? {...c, name, color: input.color} : c
    ),
    dirtySinceExport: true,
  }));
  return null;
}

/** 클래스를 쓰는 어노테이션 수. */
export function classUsage(state: DemoState, classId: string): number {
  let count = 0;
  for (const rows of Object.values(state.annotations)) {
    for (const row of rows) if (row.class_id === classId) count++;
  }
  return count;
}

/** 쓰는 라벨이 있으면 지우지 않는다. */
export function deleteClass(store: DemoStore, classId: string): ClassError | null {
  if (classUsage(store.getState(), classId) > 0) return 'inUse';
  store.setState(s => ({
    ...s,
    classes: s.classes.filter(c => c.id !== classId),
    dirtySinceExport: true,
  }));
  return null;
}

export function markExported(store: DemoStore) {
  store.setState(s => (s.dirtySinceExport ? {...s, dirtySinceExport: false} : s));
}

export function clearAll(store: DemoStore) {
  store.setState(state => ({...EMPTY_STATE, loadRevision: state.loadRevision + 1}));
}

export interface ApplyCvpResult {
  /** 어노테이션을 넣은 샘플 수. */
  samples: number;
  /** 넣은 어노테이션 수. */
  annotations: number;
  /** 새로 만든 클래스 수. */
  classes: number;
  /** 같은 이름의 샘플이 없어 넣지 못한 어노테이션 수. */
  unmatched: number;
  /** 읽지 못한 줄 수. */
  invalid: number;
}

/**
 * CVP 파일의 어노테이션을 이름이 같은 샘플에 넣는다(그 샘플의 어노테이션을 바꾼다). 클래스는 이름으로 맞추고
 * 없으면 힌트(색 · 도형)로 만든다.
 */
export function applyCvp(store: DemoStore, parsed: ParsedCvp): ApplyCvpResult {
  const result: ApplyCvpResult = {
    samples: 0,
    annotations: 0,
    classes: 0,
    unmatched: 0,
    invalid: parsed.diagnostics.filter(d => d.code === 'badItem').length,
  };
  store.setState(state => {
    const classes = [...state.classes];
    const classByName = new Map(classes.map(c => [c.name.trim().toLowerCase(), c]));
    const sampleByName = new Map(state.samples.map(s => [s.name.toLowerCase(), s]));
    const annotations = {...state.annotations};
    const touched = new Set<string>();

    const classFor = (name: string): TsClass => {
      const key = name.trim().toLowerCase();
      const found = classByName.get(key);
      if (found) return found;
      const hint = parsed.classHints[name] ?? {};
      const cls: TsClass = {
        id: newId(),
        name: name.trim(),
        color: hint.color ?? CLASS_COLORS[classes.length % CLASS_COLORS.length],
        geometry_type: hint.geometry_type ?? 'time_range',
        hotkey: nextHotkey(classes),
      };
      classes.push(cls);
      classByName.set(key, cls);
      result.classes++;
      return cls;
    };

    for (const entry of parsed.samples) {
      const sample = sampleByName.get(entry.name.toLowerCase());
      if (!sample) {
        result.unmatched += entry.items.length;
        continue;
      }
      annotations[sample.id] = entry.items.map(item => ({
        id: newId(),
        class_id: classFor(item.class_name).id,
        geometry_type: item.geometry_type,
        geometry: item.geometry,
        frame_index: item.frame_index,
        track_id: item.track_id,
        is_locked: item.is_locked,
        is_hidden: item.is_hidden,
      }));
      touched.add(sample.id);
      result.annotations += entry.items.length;
    }
    result.samples = touched.size;
    if (touched.size === 0 && result.classes === 0) return state;
    return {
      ...state,
      classes,
      annotations,
      samples: state.samples.map(s =>
        touched.has(s.id) ? {...s, updated_at: stamp()} : s
      ),
      loadRevision: state.loadRevision + 1,
    };
  });
  return result;
}
