/**
 * Column profiling and role inference for time-series uploads. Given a header
 * and the first rows of a table, decide which column is the timestamp, which
 * one names the series, and which ones are channels — the defaults the
 * mapping step shows, which the user can then override.
 * Design: docs/plans/time-series-dataset-roadmap.md §4.3.
 */
import {TS_MAX_CHANNELS} from '~/intake/constants';
import type {ResampleOption, TimestampFormat} from '@cvprun/labeling-timeseries';

import {wallToUtc} from '~/intake/tz';

export type ColumnRole =
  | 'timestamp'
  | 'series_id'
  | 'target'
  | 'covariate_past'
  | 'covariate_known'
  | 'static'
  | 'ignore';

export const COLUMN_ROLES: readonly ColumnRole[] = [
  'timestamp',
  'series_id',
  'target',
  'covariate_past',
  'covariate_known',
  'static',
  'ignore',
];

export type ColumnDtype = 'f64' | 'i64' | 'str' | 'bool' | 'empty';

export interface ColumnProfile {
  name: string;
  dtype: ColumnDtype;
  /** First non-empty values, as text. */
  sample: string[];
  /** Distinct non-empty values, counted up to DISTINCT_CAP + 1. */
  distinct: number;
  nullRatio: number;
  /** Set when ≥ 90% of non-empty values parse as a timestamp. */
  timestampFormat?: TimestampFormat;
}

export interface ColumnMapping {
  roles: Record<string, ColumnRole>;
  timezone: string;
  timestampFormat: TimestampFormat;
  resample: ResampleOption;
  units: Record<string, string>;
}

export type MappingIssueCode =
  | 'no_timestamp'
  | 'multiple_timestamps'
  | 'timestamp_unparsable'
  | 'no_target'
  | 'multiple_series_id'
  | 'too_many_channels';

export interface MappingIssue {
  code: MappingIssueCode;
  column?: string;
}

const DISTINCT_CAP = 1000;
const SAMPLE_COUNT = 3;
const TIMESTAMP_SHARE = 0.9;
const IGNORE_NULL_RATIO = 0.95;
const KNOWN_COVARIATE_MAX_DISTINCT = 50;

const TIMESTAMP_NAME =
  /^(ts|time|timestamp|date|datetime|ds|t)$|(^|_)(time|timestamp|datetime|date)$/i;
const SERIES_NAME =
  /^(id|unique_id|item_id|series|series_id|machine|machine_id|device|device_id|sensor|sensor_id|asset|asset_id|item)$|_id$/i;
const UNIT_SUFFIX = /^(.*?)[\s_]*[([]([^)\]]{1,16})[)\]]$/;

const NULL_TOKENS = new Set(['', 'na', 'n/a', 'nan', 'null', 'none', '-']);

/** True for the textual spellings of a missing value. */
export function isNullToken(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'number') return Number.isNaN(value);
  if (typeof value !== 'string') return false;
  return NULL_TOKENS.has(value.trim().toLowerCase());
}

const ISO_OFFSET =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})$/i;
const YMD_HMS =
  /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?$/;
const YMD = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/;

function asText(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value).trim();
}

function asNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'boolean') return value ? 1 : 0;
  const text = asText(value);
  return text === '' ? NaN : Number(text);
}

/** Format a single raw value looks like, or null when it is not a timestamp. */
export function detectTimestampFormat(value: unknown): TimestampFormat | null {
  if (value instanceof Date) return 'iso8601';
  if (typeof value === 'number' || typeof value === 'bigint') {
    const n = Number(value);
    if (n >= 1e11 && n < 1e14) return 'epoch_ms';
    if (n >= 1e8 && n < 1e11) return 'epoch_s';
    return null;
  }
  const text = asText(value);
  if (ISO_OFFSET.test(text)) return 'iso8601';
  if (YMD_HMS.test(text)) return 'ymd_hms';
  if (YMD.test(text)) return 'ymd';
  if (/^\d+(\.\d+)?$/.test(text)) return detectTimestampFormat(Number(text));
  return null;
}

function fraction(ms: string | undefined): number {
  if (!ms) return 0;
  return Math.round(Number(`0.${ms}`) * 1000);
}

/**
 * UTC milliseconds of a raw value, or null. Readings without an offset are
 * wall-clock times in `timeZone`.
 */
export function parseTimestamp(
  raw: unknown,
  format: TimestampFormat,
  timeZone: string
): number | null {
  if (isNullToken(raw)) return null;
  if (raw instanceof Date) {
    const t = raw.getTime();
    return Number.isNaN(t) ? null : t;
  }
  // A number under a text format was already decoded to UTC ms by the reader
  // (Parquet TIMESTAMP columns).
  if (typeof raw === 'number' && format !== 'epoch_s' && format !== 'epoch_ms') {
    return Number.isFinite(raw) ? Math.round(raw) : null;
  }
  switch (format) {
    case 'epoch_ms':
    case 'epoch_s': {
      const n = asNumber(raw);
      if (!Number.isFinite(n)) return null;
      return Math.round(format === 'epoch_s' ? n * 1000 : n);
    }
    case 'iso8601': {
      const text = asText(raw);
      if (!ISO_OFFSET.test(text)) {
        // A column mostly carrying offsets can still hold a few bare readings.
        return parseTimestamp(raw, 'ymd_hms', timeZone);
      }
      const t = Date.parse(text.replace(' ', 'T'));
      return Number.isNaN(t) ? null : t;
    }
    case 'ymd_hms': {
      const m = YMD_HMS.exec(asText(raw));
      if (!m) return parseTimestamp(raw, 'ymd', timeZone);
      return wallToUtc(
        {
          year: Number(m[1]),
          month: Number(m[2]),
          day: Number(m[3]),
          hour: Number(m[4]),
          minute: Number(m[5]),
          second: Number(m[6] ?? 0),
          ms: fraction(m[7]),
        },
        timeZone
      );
    }
    case 'ymd': {
      const m = YMD.exec(asText(raw));
      if (!m) return null;
      return wallToUtc(
        {
          year: Number(m[1]),
          month: Number(m[2]),
          day: Number(m[3]),
          hour: 0,
          minute: 0,
          second: 0,
          ms: 0,
        },
        timeZone
      );
    }
  }
}

function dtypeOf(values: unknown[]): ColumnDtype {
  if (values.length === 0) return 'empty';
  let numeric = true;
  let integer = true;
  let bool = true;
  for (const v of values) {
    if (typeof v === 'boolean') {
      numeric = false;
      continue;
    }
    const text = asText(v).toLowerCase();
    if (text !== 'true' && text !== 'false') bool = false;
    const n = asNumber(v);
    if (!Number.isFinite(n)) {
      numeric = false;
    } else if (!Number.isInteger(n)) {
      integer = false;
    }
    if (!numeric && !bool) break;
  }
  if (bool) return 'bool';
  if (numeric) return integer ? 'i64' : 'f64';
  return 'str';
}

/** Profile every column from a header and the first rows (row-major). */
export function profileColumns(header: string[], rows: unknown[][]): ColumnProfile[] {
  return header.map((name, col) => {
    const present: unknown[] = [];
    let nulls = 0;
    for (const row of rows) {
      const v = row[col];
      if (isNullToken(v)) nulls++;
      else present.push(v);
    }
    const distinct = new Set<string>();
    for (const v of present) {
      distinct.add(asText(v));
      if (distinct.size > DISTINCT_CAP) break;
    }
    const profile: ColumnProfile = {
      name,
      dtype: dtypeOf(present),
      sample: present.slice(0, SAMPLE_COUNT).map(asText),
      distinct: distinct.size,
      nullRatio: rows.length === 0 ? 1 : nulls / rows.length,
    };
    const format = timestampFormatOf(name, present);
    if (format) profile.timestampFormat = format;
    return profile;
  });
}

function timestampFormatOf(
  name: string,
  values: unknown[]
): TimestampFormat | undefined {
  if (values.length === 0) return undefined;
  const counts = new Map<TimestampFormat, number>();
  for (const v of values) {
    const f = detectTimestampFormat(v);
    if (f) counts.set(f, (counts.get(f) ?? 0) + 1);
  }
  let best: TimestampFormat | undefined;
  let bestCount = 0;
  let total = 0;
  for (const [f, c] of counts) {
    total += c;
    if (c > bestCount) {
      best = f;
      bestCount = c;
    }
  }
  if (!best || total / values.length < TIMESTAMP_SHARE) return undefined;
  // Plain numbers are only timestamps when the column says so by name.
  if ((best === 'epoch_ms' || best === 'epoch_s') && !TIMESTAMP_NAME.test(name)) {
    return undefined;
  }
  // Offsets and bare readings mixed in one column: iso8601 handles both.
  if (counts.has('iso8601') && best === 'ymd_hms') best = 'iso8601';
  return best;
}

/** Unit parsed from a trailing `(°C)` / `[bar]` in a column name. */
export function unitFromName(name: string): string | undefined {
  const m = UNIT_SUFFIX.exec(name.trim());
  return m && m[1] ? m[2].trim() : undefined;
}

/** Default roles for profiled columns (the mapping step pre-fills these). */
export function inferMapping(
  profiles: ColumnProfile[],
  timezone: string
): ColumnMapping {
  const roles: Record<string, ColumnRole> = {};
  const units: Record<string, string> = {};

  const timestamp =
    profiles.find(p => p.timestampFormat && TIMESTAMP_NAME.test(p.name)) ??
    profiles.find(
      p =>
        p.timestampFormat &&
        p.timestampFormat !== 'epoch_ms' &&
        p.timestampFormat !== 'epoch_s'
    );
  const series = profiles.find(
    p =>
      p !== timestamp &&
      p.dtype === 'str' &&
      p.distinct <= DISTINCT_CAP &&
      SERIES_NAME.test(p.name)
  );

  for (const p of profiles) {
    if (p === timestamp) roles[p.name] = 'timestamp';
    else if (p === series) roles[p.name] = 'series_id';
    else if (p.dtype === 'empty' || p.nullRatio > IGNORE_NULL_RATIO)
      roles[p.name] = 'ignore';
    else if (p.dtype === 'f64' || p.dtype === 'i64') roles[p.name] = 'target';
    else if (p.dtype === 'bool') roles[p.name] = 'covariate_known';
    else if (p.distinct <= KNOWN_COVARIATE_MAX_DISTINCT)
      roles[p.name] = 'covariate_known';
    else roles[p.name] = 'ignore';
    const unit = unitFromName(p.name);
    if (unit && roles[p.name] !== 'ignore') units[p.name] = unit;
  }

  return {
    roles,
    timezone,
    timestampFormat: timestamp?.timestampFormat ?? 'iso8601',
    resample: 'none',
    units,
  };
}

/** Channel columns (target and covariates) in header order. */
export function channelColumns(
  mapping: ColumnMapping,
  header: readonly string[]
): string[] {
  return header.filter(name => {
    const role = mapping.roles[name];
    return role === 'target' || role === 'covariate_past' || role === 'covariate_known';
  });
}

/** Problems that block normalizing with this mapping. */
export function validateMapping(
  mapping: ColumnMapping,
  profiles: ColumnProfile[]
): MappingIssue[] {
  const issues: MappingIssue[] = [];
  const header = profiles.map(p => p.name);
  const timestamps = header.filter(n => mapping.roles[n] === 'timestamp');
  if (timestamps.length === 0) issues.push({code: 'no_timestamp'});
  if (timestamps.length > 1)
    issues.push({code: 'multiple_timestamps', column: timestamps[1]});
  if (timestamps.length === 1) {
    const profile = profiles.find(p => p.name === timestamps[0]);
    if (profile && profile.dtype !== 'empty') {
      const parsed = profile.sample.filter(
        v => parseTimestamp(v, mapping.timestampFormat, mapping.timezone) !== null
      );
      if (parsed.length === 0) {
        issues.push({code: 'timestamp_unparsable', column: timestamps[0]});
      }
    }
  }
  if (!header.some(n => mapping.roles[n] === 'target'))
    issues.push({code: 'no_target'});
  const series = header.filter(n => mapping.roles[n] === 'series_id');
  if (series.length > 1) issues.push({code: 'multiple_series_id', column: series[1]});
  if (channelColumns(mapping, header).length > TS_MAX_CHANNELS) {
    issues.push({code: 'too_many_channels'});
  }
  return issues;
}
