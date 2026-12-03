import type {TimeSeriesSampleMeta} from '@/types/timeseries';

/**
 * The time-series facts recorded at upload (`metadata.ts`), or null when the
 * sample has none. Only the shape the gallery and editor rely on is checked.
 * 앱의 `lib/samples.ts` 에 있는 같은 함수의 사본이다.
 */
export function timeSeriesMetaOf(
  sample: {metadata?: Record<string, unknown> | null} | null | undefined
): TimeSeriesSampleMeta | null {
  const ts = sample?.metadata?.ts as Partial<TimeSeriesSampleMeta> | undefined;
  if (
    !ts ||
    typeof ts.start_ms !== 'number' ||
    typeof ts.end_ms !== 'number' ||
    typeof ts.rows !== 'number' ||
    !Array.isArray(ts.channels)
  ) {
    return null;
  }
  return ts as TimeSeriesSampleMeta;
}
