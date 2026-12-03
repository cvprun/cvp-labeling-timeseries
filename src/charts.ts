/**
 * 시계열 편집기의 공개 진입점: 읽기 전용 차트. 앱의 공식 데이터셋 미리보기와 업로드 열 맞춤 단계가 쓴다.
 * 편집 화면(`TimeSeriesEditor`)은 가져오지 않는다. 차트의 문구는 `editorTsI18n` 을 등록해야 보인다.
 */
export {
  default as TimeSeriesPlot,
  type PlotArea,
  type PlotChannel,
} from '@/components/TimeSeriesPlot';
export {
  default as TimeSeriesStack,
  type StackChannel,
} from '@/components/TimeSeriesStack';
export {
  default as TimeSeriesMiniChart,
  type MiniChartSeries,
} from '@/components/TimeSeriesMiniChart';
export {channelColors} from '@/lib/colors';
export type {TsLabel} from '@/store/timeseries-editor';
export {editorTsI18n} from '@/i18n/resources';
