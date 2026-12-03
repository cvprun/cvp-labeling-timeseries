/**
 * 데모 앱의 메모리 스토어(docs/guides/demo-app.md). 서버 · 저장소가 없다. 새로 고치면 사라진다. 상태는
 * 바꿀 때마다 새 객체로 갈아 끼운다(`useSyncExternalStore` 가 참조로 바뀜을 안다).
 */
import type {
  AnnotationRow,
  TimeSeriesColumns,
  TsClass,
  TsSample,
} from '@cvprun/labeling-timeseries';

export interface Store<S> {
  getState(): S;
  setState(update: (state: S) => S): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<S>(initial: S): Store<S> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    setState(update) {
      const next = update(state);
      if (next === state) return;
      state = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** 데모의 데이터셋 id. 데이터셋은 하나뿐이다. */
export const DATASET_ID = 'local';

export interface DemoState {
  /** 놓은 순서. 이전 · 다음 샘플 이동이 이 순서를 따른다. */
  samples: TsSample[];
  /** 샘플 id → 메모리의 열. 샘플 행과 따로 둔다(행이 바뀌어도 열은 그대로다). */
  columns: Record<string, TimeSeriesColumns>;
  classes: TsClass[];
  /** 샘플 id → 어노테이션 행. */
  annotations: Record<string, AnnotationRow[]>;
  openSampleId: string | null;
  /** 마지막 내보내기 뒤에 저장한 것이 있는가. 참이면 떠날 때 묻는다. */
  dirtySinceExport: boolean;
  /**
   * 바깥(CVP 파일)에서 어노테이션을 넣을 때마다 오른다. 편집기는 샘플을 열 때 한 번만 어노테이션을 읽으므로
   * 앱이 이 값을 편집기의 `key` 에 넣어 다시 그린다.
   */
  loadRevision: number;
}

export const EMPTY_STATE: DemoState = {
  samples: [],
  columns: {},
  classes: [],
  annotations: {},
  openSampleId: null,
  dirtySinceExport: false,
  loadRevision: 0,
};

/** 앱이 쓰는 하나뿐인 스토어. 시험은 `createStore` 로 따로 만든다. */
export const demoStore = createStore<DemoState>(EMPTY_STATE);
