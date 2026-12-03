import type {HostMutation, TimeSeriesEditorHost} from '@/host/host';

/**
 * 시험 · 스토리용 가짜 host. 기본값은 빈 데이터이고 저장은 성공한다. 선택 묶음은 모두 준다. 바꿀 항목만
 * `overrides` 로 주고, 묶음을 끄려면 `{sampleStatus: undefined}` 를 준다. 기본 데이터는 모듈 상수다. 렌더마다 새 배열을 돌려주면 그 값에 걸린 effect 가 되풀이된다.
 */
const EMPTY: readonly never[] = [];
const IDLE_MUTATION: HostMutation<never> = {
  mutate: () => {},
  mutateAsync: () => Promise.resolve(undefined),
  isPending: false,
};
const WRITABLE = {writable: true, lockReason: null};
const NO_SERIES = {data: undefined, isError: false, error: null};
const DATE_TIME = {
  formatDate: (value: number) => new Date(value).toISOString().slice(0, 10),
  formatDateTime: (value: number) => new Date(value).toISOString(),
  formatClock: (value: number) => new Date(value).toISOString().slice(11, 19),
  timezone: 'UTC',
};

export function createFakeHost(
  overrides: Partial<TimeSeriesEditorHost> = {}
): TimeSeriesEditorHost {
  return {
    useSample: () => ({data: undefined, isLoading: false}),
    useSiblingSamples: () => ({data: EMPTY, isLoading: false}),
    useAnnotations: () => ({data: EMPTY, isLoading: false}),
    useReplaceAnnotations: () => IDLE_MUTATION,
    useClasses: () => ({data: EMPTY, isLoading: false}),
    useWritable: () => WRITABLE,
    useTimeSeriesColumns: () => NO_SERIES,
    useFormatDateTime: () => DATE_TIME,
    useIsDarkTheme: () => false,
    saveErrorKind: () => 'failed',
    errorText: error => (error instanceof Error ? error.message : String(error)),
    sampleStatus: {useUpdateSampleStatus: () => IDLE_MUTATION},
    ...overrides,
  };
}
