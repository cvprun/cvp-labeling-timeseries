import type {AnnotationRow, DatasetLockReason, SaveItem} from '@/types/annotation';
import type {TimeSeriesColumns, TimeSeriesSampleMeta} from '@/types/timeseries';

/**
 * 시계열 편집기의 host 포트(docs/guides/editor-boundary.md "host 포트"). 편집기가 앱에서 받는 것은 이것뿐이다.
 * 항목은 앱의 데이터 훅과 같은 이름 · 모양이고, 앱은 지금의 훅을 묶어 준다. 편집기 코드는 `host/hooks.ts` 의
 * 같은 이름 훅을 부른다.
 *
 * 훅을 돌려받는 항목은 메서드 꼴로 적는다. 메서드의 인자는 양방향으로 맞춰 보므로 앱 훅의 인자 타입(예:
 * `GeometryType`)이 이 파일의 넓은 타입(`string`)과 달라도 묶을 수 있다.
 */

export interface HostQuery<T> {
  data: T | undefined;
  isLoading: boolean;
}

export interface HostMutation<V, R = unknown> {
  mutate(vars: V): void;
  mutateAsync(vars: V): Promise<R>;
  isPending: boolean;
}

/** 샘플의 작업 상태. */
export type TsSampleStatus = 'unlabeled' | 'in_progress' | 'labeled' | 'reviewed';

/** 편집기가 읽는 샘플 행. */
export interface TsSample {
  id: string;
  dataset_id: string;
  name: string;
  status: TsSampleStatus;
  metadata: Record<string, unknown>;
  updated_at: string;
}

/** 편집기가 읽는 클래스 행. */
export interface TsClass {
  id: string;
  name: string;
  color: string;
  geometry_type: string;
  hotkey: string | null;
}

/** 샘플의 열(Parquet 를 푼 것). */
export interface TsSeriesQuery {
  data: {columns: TimeSeriesColumns; meta: TimeSeriesSampleMeta | null} | undefined;
  isError: boolean;
  error: unknown;
}

/** 사용자 설정(시간대 · 날짜 · 시각 형식)에 맞춘 시각 표시. */
export interface TsDateTimeFormat {
  formatDate(value: number): string;
  formatDateTime(value: number): string;
  formatClock(
    value: number,
    overrides?: {showSeconds?: boolean; fractionalDigits?: number}
  ): string;
  timezone: string | undefined;
}

/** 저장 실패의 갈래. `conflict` 는 그 사이 다른 사람이 저장한 것, `locked` 는 잠긴 데이터셋이다. */
export type SaveErrorKind = 'conflict' | 'locked' | 'failed';

export interface TimeSeriesEditorHost {
  useSample(sampleId: string | undefined): HostQuery<TsSample>;
  /** 샘플 목록 순서(갤러리와 같다). 이전 · 다음 샘플 이동에 쓴다. */
  useSiblingSamples(datasetId: string | undefined): HostQuery<readonly {id: string}[]>;
  useAnnotations(sampleId: string | undefined): HostQuery<readonly AnnotationRow[]>;
  /** 샘플의 어노테이션을 통째로 바꾼다. */
  useReplaceAnnotations(): HostMutation<{sampleId: string; items: SaveItem[]}>;
  useClasses(datasetId: string | undefined): HostQuery<readonly TsClass[]>;
  useUpdateSample(sampleId: string | undefined): HostMutation<{status: TsSampleStatus}>;
  /** 데이터셋에 쓸 수 있는가. 잠겼으면 까닭(편집기 위의 띠가 알린다). */
  useWritable(datasetId: string | undefined): {
    writable: boolean;
    lockReason: DatasetLockReason | null;
  };
  useTimeSeriesColumns(
    datasetId: string | undefined,
    sampleId: string | undefined,
    updatedAt: string | undefined
  ): TsSeriesQuery;
  useFormatDateTime(): TsDateTimeFormat;
  useIsDarkTheme(): boolean;
  saveErrorKind(error: unknown): SaveErrorKind;
  /** 오류를 사람이 읽을 문구로. */
  errorText(error: unknown): string;
}
