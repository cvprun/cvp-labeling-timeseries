/**
 * Time-series dataset types — sample metadata, column payloads, time-range labels.
 * Schema owner: postgres/510-datasets/ (dataset_type 'time_series', geometry 'time_range').
 * Design: docs/plans/time-series-dataset-roadmap.md §4.1.
 */

/** Role a channel plays in training (target vs. covariates). */
export type ChannelRole = 'target' | 'covariate_past' | 'covariate_known';

/** Stored value type of a channel column in the normalized Parquet file. */
export type ChannelDtype = 'f64' | 'i64' | 'str' | 'bool';

export interface TimeSeriesChannel {
  name: string;
  role: ChannelRole;
  dtype: ChannelDtype;
  unit?: string;
  min?: number;
  max?: number;
  nulls?: number;
  /** Distinct values of a string channel (only when small). */
  values?: string[];
}

export type TimestampFormat = 'iso8601' | 'epoch_s' | 'epoch_ms' | 'ymd_hms' | 'ymd';

export type ResampleOption = 'none' | '1m' | '5m' | '10m' | '1h' | '1d';

/** Where the normalized series came from (the raw file is not kept). */
export interface TimeSeriesSource {
  format: 'csv' | 'parquet' | 'jsonl';
  file: string;
  mapping: {timestamp: string; series_id?: string};
  timestamp_format: TimestampFormat;
  resample: ResampleOption | null;
}

/** `samples.metadata.ts` of a time-series sample. */
export interface TimeSeriesSampleMeta {
  version: 1;
  series_id: string;
  /** IANA name picked at upload; display only (stored values are UTC ms). */
  timezone: string;
  start_ms: number;
  end_ms: number;
  rows: number;
  /** Most common step; null when irregular. */
  interval_ms: number | null;
  regular: boolean;
  /** Column order in the Parquet file (after `ts`). */
  channels: TimeSeriesChannel[];
  static?: Record<string, string | number | boolean>;
  source?: TimeSeriesSource;
}

/** Column payload of one series, in memory. */
export interface TimeSeriesColumns {
  /** UTC milliseconds, ascending. */
  ts: Float64Array;
  /** Numeric channels hold NaN for nulls; string channels hold null. */
  channels: Record<string, Float64Array | (string | null)[]>;
}

export type TimeRangeKind = 'range' | 'event' | 'window';

/** `annotations.geometry` when `geometry_type = 'time_range'`. */
export interface TimeRangeGeometry {
  start_ms: number;
  /** >= start_ms; equal for an event. */
  end_ms: number;
  /** Absent means every channel. */
  channels?: string[];
  kind?: TimeRangeKind;
  /**
   * Score and origin of a label accepted from an AI suggestion in app.cvp.run (0..1). This app
   * makes no suggestions; the fields stay so CVP-format imports and exports keep them.
   */
  score?: number;
  source?: 'manual' | 'ai';
}

export type TimeSeriesViewMode = 'overlay' | 'stack' | 'table';

export type TimeSeriesEditorMode = 'ranges' | 'windows';
