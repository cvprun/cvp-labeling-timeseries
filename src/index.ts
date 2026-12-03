/** 시계열 편집기의 공개 진입점(docs/guides/host-port.md). */
export {
  default as TimeSeriesEditor,
  type TimeSeriesEditorProps,
} from '@/TimeSeriesEditor';
export {default as EditorHostProvider} from '@/host/HostProvider';
export type {
  HostMutation,
  HostQuery,
  SaveErrorKind,
  TimeSeriesEditorHost,
  TsClass,
  TsDateTimeFormat,
  TsSample,
  TsSampleStatus,
  TsSampleStatusFeature,
  TsSeriesQuery,
} from '@/host/host';
export type {TsHostFeatures} from '@/host/hooks';
// host 가 구현에 쓰는 행 · 입력(어노테이션 행 · 저장 항목 · 샘플의 열과 메타데이터).
export type {AnnotationRow, DatasetLockReason, SaveItem} from '@/types/annotation';
export type {
  ChannelDtype,
  ChannelRole,
  ResampleOption,
  TimeRangeGeometry,
  TimeSeriesChannel,
  TimeSeriesColumns,
  TimeSeriesEditorMode,
  TimeSeriesSampleMeta,
  TimeSeriesSource,
  TimestampFormat,
} from '@/types/timeseries';
export {editorTsI18n} from '@/i18n/resources';
