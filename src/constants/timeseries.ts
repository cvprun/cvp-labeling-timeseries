/**
 * 시계열 편집기의 상수. 앱의 `constants/timeseries.ts`(가져오기 한도 등)에서 편집기가 쓰는 것만 옮겨 둔
 * 사본이다.
 */
import type {TimeSeriesViewMode} from '@/types/timeseries';

/** Window sizes offered by the window-classification mode (ms). */
export const TS_WINDOW_OPTIONS: readonly number[] = [
  60_000,
  300_000,
  900_000,
  3_600_000,
  6 * 3_600_000,
  86_400_000,
];

/** localStorage prefix for editor preferences (view mode, normalize, …). */
export const TS_STORAGE_PREFIX = 'cvp.annotate.ts.';

/** Width of the channel header column left of each stacked row, px. */
export const TS_STACK_HEADER_W = 148;

/** Editor view modes in the order `Shift+V` cycles through. */
export const TS_VIEW_MODES: readonly TimeSeriesViewMode[] = [
  'overlay',
  'stack',
  'table',
];
