/** 시계열 편집기의 공개 진입점(docs/guides/editor-boundary.md). */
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
  TsSeriesQuery,
} from '@/host/host';
export type {TimeSeriesEditorMode} from '@/types/timeseries';
export {editorTsI18n} from '@/i18n/resources';
