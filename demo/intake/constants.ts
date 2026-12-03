/** 시계열 파일 읽기의 한도와 값. labeling.cvp.run 의 `constants/timeseries.ts` 에서 쓰는 것만 옮겼다. */
import type {ResampleOption} from '@cvprun/labeling-timeseries';

/** Rows per uploaded series (after normalization). */
export const TS_MAX_ROWS = 5_000_000;

/** Channel columns per series. */
export const TS_MAX_CHANNELS = 64;

/** Largest source file accepted. */
export const TS_MAX_FILE_BYTES = 512 * 1024 * 1024;

/** Longest series id kept in a sample name. */
export const TS_SERIES_ID_MAX = 200;

/** Rows read to profile the columns. */
export const TS_PROFILE_ROWS = 5_000;

/** Parquet row group size (test fixtures only). */
export const TS_ROW_GROUP_SIZE = 65_536;

/** Parquet key-value metadata key holding `metadata.ts` as JSON. */
export const TS_PARQUET_META_KEY = 'cvp.ts';

export const TS_RESAMPLE_MS: Record<ResampleOption, number | null> = {
  none: null,
  '1m': 60_000,
  '5m': 300_000,
  '10m': 600_000,
  '1h': 3_600_000,
  '1d': 86_400_000,
};
