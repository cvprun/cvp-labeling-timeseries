/**
 * Normalizes a source table into one in-memory series per series id: parsed
 * UTC-ms timestamps sorted ascending (later duplicate rows win), numeric
 * channels as Float64Array with NaN for missing values, string channels as
 * arrays. Nothing is interpolated (roadmap D5); resampling is opt-in.
 * Design: docs/plans/time-series-dataset-roadmap.md §4.3.
 */
import {
  TS_MAX_CHANNELS,
  TS_MAX_ROWS,
  TS_RESAMPLE_MS,
  TS_SERIES_ID_MAX,
} from '~/intake/constants';
import type {
  TimeSeriesChannel,
  TimeSeriesColumns,
  TimeSeriesSampleMeta,
} from '@cvprun/labeling-timeseries';

import {
  channelColumns,
  isNullToken,
  parseTimestamp,
  type ColumnMapping,
} from '~/intake/schema';

import type {TsSource} from '~/intake/sources';

/** Distinct series cap per upload — each becomes one sample. */
export const TS_MAX_SERIES = 10_000;
const STRING_VALUES_MAX = 50;
const REGULAR_SHARE = 0.99;

export class TsLimitError extends Error {
  constructor(
    readonly limit: 'rows' | 'channels' | 'series',
    readonly value: number
  ) {
    super(`time series ${limit} limit exceeded (${value})`);
    this.name = 'TsLimitError';
  }
}

export class TsMissingTimestampError extends Error {
  constructor(readonly file: string) {
    super(`${file}: no timestamp column`);
    this.name = 'TsMissingTimestampError';
  }
}

export interface NormalizedSeries {
  seriesId: string;
  /** `<seriesId>.parquet`, unique within the upload. */
  sampleName: string;
  columns: TimeSeriesColumns;
  meta: TimeSeriesSampleMeta;
}

export interface NormalizeWarnings {
  /** Rows dropped because the timestamp was missing or unparsable. */
  badTimestamps: number;
  /** Rows replaced by a later row with the same timestamp. */
  duplicates: number;
  /** Non-empty numeric cells that were not numbers. */
  nonNumeric: number;
  /** Static columns that held more than one value in a series. */
  staticConflicts: string[];
}

export interface NormalizeResult {
  series: NormalizedSeries[];
  warnings: NormalizeWarnings;
  rows: number;
}

export interface NormalizeInput {
  /** Files read in order; rows with the same series id land in one series. */
  sources: readonly TsSource[];
  mapping: ColumnMapping;
  onProgress?: (rows: number) => void;
  signal?: AbortSignal;
}

class GrowableF64 {
  data = new Float64Array(1024);
  length = 0;
  push(v: number) {
    if (this.length === this.data.length) {
      const next = new Float64Array(this.data.length * 2);
      next.set(this.data);
      this.data = next;
    }
    this.data[this.length++] = v;
  }
  view(): Float64Array {
    return this.data.subarray(0, this.length);
  }
}

interface Accumulator {
  id: string;
  files: Set<string>;
  format: TsSource['format'];
  ts: GrowableF64;
  nums: GrowableF64[];
  strs: (string | null)[][];
  statics: Record<string, string | number | boolean>;
}

/** Sample-name stem for a series id: no path separators, bounded length. */
export function seriesStem(id: string): string {
  const cleaned = id
    .replace(/[/\\]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, TS_SERIES_ID_MAX);
  return cleaned === '' ? 'series' : cleaned;
}

function fileStem(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'boolean') return value ? 1 : 0;
  const text = String(value).trim();
  if (text === 'true') return 1;
  if (text === 'false') return 0;
  return Number(text);
}

function toText(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value).trim();
}

/** Normalizes every source into per-series columns. */
export async function normalize(input: NormalizeInput): Promise<NormalizeResult> {
  const {sources, mapping, onProgress, signal} = input;
  if (sources.length === 0) throw new Error('no sources');
  const warnings: NormalizeWarnings = {
    badTimestamps: 0,
    duplicates: 0,
    nonNumeric: 0,
    staticConflicts: [],
  };
  const conflicts = new Set<string>();
  const series = new Map<string, Accumulator>();
  // Streaming readers hand out rows only, so each header comes from a preview.
  const firstHeader = (await sources[0].preview(1)).header;
  const channels = channelColumns(mapping, firstHeader);
  if (channels.length > TS_MAX_CHANNELS)
    throw new TsLimitError('channels', channels.length);
  const numericChannel: boolean[] = channels.map(() => true);
  const decided: boolean[] = channels.map(() => false);
  let totalRows = 0;

  const accumulatorFor = (id: string, source: TsSource): Accumulator => {
    let acc = series.get(id);
    if (!acc) {
      if (series.size >= TS_MAX_SERIES)
        throw new TsLimitError('series', series.size + 1);
      acc = {
        id,
        files: new Set(),
        format: source.format,
        ts: new GrowableF64(),
        nums: channels.map(() => new GrowableF64()),
        strs: channels.map(() => []),
        statics: {},
      };
      series.set(id, acc);
    }
    acc.files.add(source.name);
    return acc;
  };

  for (const source of sources) {
    const header =
      source === sources[0] ? firstHeader : (await source.preview(1)).header;
    const tsCol = header.findIndex(n => mapping.roles[n] === 'timestamp');
    if (tsCol < 0) throw new TsMissingTimestampError(source.name);
    const idCol = header.findIndex(n => mapping.roles[n] === 'series_id');
    // -1 = this file lacks the channel; its rows get a missing value.
    const channelCols = channels.map(n => header.indexOf(n));
    const staticCols = header.flatMap((n, i) =>
      mapping.roles[n] === 'static' ? [i] : []
    );
    const defaultId = seriesStem(fileStem(source.name));

    await source.scan(batch => {
      for (let c = 0; c < channels.length; c++) {
        if (decided[c] || channelCols[c] < 0) continue;
        const col = batch.columns[channelCols[c]];
        for (let r = 0; r < batch.length; r++) {
          const v = col[r];
          if (isNullToken(v)) continue;
          numericChannel[c] = Number.isFinite(toNumber(v));
          decided[c] = true;
          if (!numericChannel[c]) {
            // Rows seen before the first value were all empty; keep them aligned.
            for (const acc of series.values()) {
              acc.strs[c] = new Array<string | null>(acc.ts.length).fill(null);
            }
          }
          break;
        }
      }
      const tsValues = batch.columns[tsCol];
      const idValues = idCol >= 0 ? batch.columns[idCol] : null;
      for (let r = 0; r < batch.length; r++) {
        const t = parseTimestamp(
          tsValues[r],
          mapping.timestampFormat,
          mapping.timezone
        );
        if (t === null) {
          warnings.badTimestamps++;
          continue;
        }
        const rawId = idValues ? idValues[r] : null;
        const id = isNullToken(rawId) ? defaultId : toText(rawId);
        const acc = accumulatorFor(id, source);
        if (acc.ts.length >= TS_MAX_ROWS)
          throw new TsLimitError('rows', acc.ts.length + 1);
        acc.ts.push(t);
        for (let c = 0; c < channels.length; c++) {
          const v = channelCols[c] < 0 ? null : batch.columns[channelCols[c]][r];
          if (numericChannel[c]) {
            if (isNullToken(v)) {
              acc.nums[c].push(NaN);
            } else {
              const n = toNumber(v);
              if (!Number.isFinite(n)) warnings.nonNumeric++;
              acc.nums[c].push(Number.isFinite(n) ? n : NaN);
            }
          } else {
            acc.strs[c].push(isNullToken(v) ? null : toText(v));
          }
        }
        for (const col of staticCols) {
          const v = batch.columns[col][r];
          if (isNullToken(v)) continue;
          const name = header[col];
          const value = typeof v === 'number' || typeof v === 'boolean' ? v : toText(v);
          if (!(name in acc.statics)) acc.statics[name] = value;
          else if (acc.statics[name] !== value) conflicts.add(name);
        }
      }
      totalRows += batch.length;
      onProgress?.(totalRows);
    }, signal);
  }

  warnings.staticConflicts = [...conflicts];

  const out: NormalizedSeries[] = [];
  const usedNames = new Set<string>();
  for (const acc of series.values()) {
    const built = buildSeries(acc, channels, numericChannel, mapping, warnings);
    const base = seriesStem(acc.id);
    let name = `${base}.parquet`;
    for (let n = 2; usedNames.has(name.toLowerCase()); n++) {
      name = `${base.slice(0, TS_SERIES_ID_MAX - 6)}-${n}.parquet`;
    }
    usedNames.add(name.toLowerCase());
    out.push({...built, sampleName: name});
  }
  return {series: out, warnings, rows: totalRows};
}

function buildSeries(
  acc: Accumulator,
  channels: string[],
  numeric: boolean[],
  mapping: ColumnMapping,
  warnings: NormalizeWarnings
): Omit<NormalizedSeries, 'sampleName'> {
  const raw = acc.ts.view();
  const n = raw.length;

  // Stable order by timestamp; skip the sort when the input already is.
  let order: Uint32Array | null = null;
  for (let i = 1; i < n; i++) {
    if (raw[i] < raw[i - 1]) {
      const idx = new Uint32Array(n);
      for (let k = 0; k < n; k++) idx[k] = k;
      order = idx.sort((a, b) => raw[a] - raw[b] || a - b);
      break;
    }
  }

  // Keep the last row of each run of equal timestamps.
  const keep: number[] = [];
  for (let k = 0; k < n; k++) {
    const i = order ? order[k] : k;
    const next = k + 1 < n ? (order ? order[k + 1] : k + 1) : -1;
    if (next >= 0 && raw[next] === raw[i]) {
      warnings.duplicates++;
      continue;
    }
    keep.push(i);
  }

  // TypeScript 6 는 Float64Array 의 버퍼 타입을 따진다. 이 배열들은 모두 새 ArrayBuffer 위에 있다.
  let ts: Float64Array = Float64Array.from(keep, i => raw[i]);
  let nums: Float64Array[] = acc.nums.map(g => {
    const v = g.view();
    return Float64Array.from(keep, i => v[i]);
  });
  let strs = acc.strs.map(a => keep.map(i => a[i] ?? null));

  const step = TS_RESAMPLE_MS[mapping.resample];
  if (step) {
    ({ts, nums, strs} = resample(ts, nums, strs, step));
  }

  const columns: TimeSeriesColumns = {ts, channels: {}};
  const metaChannels: TimeSeriesChannel[] = [];
  channels.forEach((name, c) => {
    const role = mapping.roles[name];
    const channelRole =
      role === 'covariate_past' || role === 'covariate_known' ? role : 'target';
    const unit = mapping.units[name];
    if (numeric[c]) {
      const values = nums[c];
      columns.channels[name] = values;
      let min = Infinity;
      let max = -Infinity;
      let nulls = 0;
      for (const v of values) {
        if (Number.isNaN(v)) nulls++;
        else {
          if (v < min) min = v;
          if (v > max) max = v;
        }
      }
      metaChannels.push({
        name,
        role: channelRole,
        dtype: 'f64',
        ...(unit ? {unit} : {}),
        ...(Number.isFinite(min) ? {min, max} : {}),
        nulls,
      });
    } else {
      const values = strs[c];
      columns.channels[name] = values;
      const distinct = new Set<string>();
      let nulls = 0;
      for (const v of values) {
        if (v === null) nulls++;
        else if (distinct.size <= STRING_VALUES_MAX) distinct.add(v);
      }
      metaChannels.push({
        name,
        role: channelRole,
        dtype: 'str',
        ...(unit ? {unit} : {}),
        nulls,
        ...(distinct.size <= STRING_VALUES_MAX ? {values: [...distinct].sort()} : {}),
      });
    }
  });

  const {interval, regular} = intervalOf(ts);
  const tsCol =
    Object.keys(mapping.roles).find(k => mapping.roles[k] === 'timestamp') ?? 'ts';
  const idCol = Object.keys(mapping.roles).find(k => mapping.roles[k] === 'series_id');
  const meta: TimeSeriesSampleMeta = {
    version: 1,
    series_id: acc.id,
    timezone: mapping.timezone,
    start_ms: ts.length ? ts[0] : 0,
    end_ms: ts.length ? ts[ts.length - 1] : 0,
    rows: ts.length,
    interval_ms: interval,
    regular,
    channels: metaChannels,
    ...(Object.keys(acc.statics).length ? {static: acc.statics} : {}),
    source: {
      format: acc.format,
      file: [...acc.files].join(', ').slice(0, 512),
      mapping: {timestamp: tsCol, ...(idCol ? {series_id: idCol} : {})},
      timestamp_format: mapping.timestampFormat,
      resample: mapping.resample === 'none' ? null : mapping.resample,
    },
  };
  return {seriesId: acc.id, columns, meta};
}

/** Bucket means (numbers, NaN ignored) and last non-null (strings). */
export function resample(
  ts: Float64Array,
  nums: Float64Array[],
  strs: (string | null)[][],
  step: number
): {ts: Float64Array; nums: Float64Array[]; strs: (string | null)[][]} {
  const buckets: number[] = [];
  const starts: number[] = [];
  for (let i = 0; i < ts.length; i++) {
    const b = Math.floor(ts[i] / step) * step;
    if (buckets.length === 0 || buckets[buckets.length - 1] !== b) {
      buckets.push(b);
      starts.push(i);
    }
  }
  starts.push(ts.length);
  const outNums = nums.map(values => {
    const out = new Float64Array(buckets.length);
    for (let k = 0; k < buckets.length; k++) {
      let sum = 0;
      let count = 0;
      for (let i = starts[k]; i < starts[k + 1]; i++) {
        const v = values[i];
        if (!Number.isNaN(v)) {
          sum += v;
          count++;
        }
      }
      out[k] = count ? sum / count : NaN;
    }
    return out;
  });
  const outStrs = strs.map(values =>
    buckets.map((_, k) => {
      for (let i = starts[k + 1] - 1; i >= starts[k]; i--) {
        if (values[i] !== null) return values[i];
      }
      return null;
    })
  );
  return {ts: Float64Array.from(buckets), nums: outNums, strs: outStrs};
}

/** Most common step between rows, and whether ≥ 99% of steps equal it. */
export function intervalOf(ts: Float64Array): {
  interval: number | null;
  regular: boolean;
} {
  if (ts.length < 2) return {interval: null, regular: false};
  const counts = new Map<number, number>();
  const stride = Math.max(1, Math.floor((ts.length - 1) / 100_000));
  let total = 0;
  for (let i = 1; i < ts.length; i += stride) {
    const d = ts[i] - ts[i - 1];
    counts.set(d, (counts.get(d) ?? 0) + 1);
    total++;
  }
  let best = 0;
  let bestCount = 0;
  for (const [d, c] of counts) {
    if (c > bestCount) {
      best = d;
      bestCount = c;
    }
  }
  const regular = bestCount / total >= REGULAR_SHARE;
  return {interval: best > 0 ? best : null, regular};
}
