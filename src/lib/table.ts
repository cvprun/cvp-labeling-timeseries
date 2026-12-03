/**
 * Pure helpers behind the editor's table view: which rows the visible range
 * holds, which labels cover a row, table selection → `time_range` geometry,
 * and the CSV of the range.
 * Design: docs/plans/time-series-table-view-roadmap.md §4.1.
 */
import type {TimeRangeGeometry} from '@/types/timeseries';

import {lowerBound, upperBound} from '@/lib/downsample';

/** CSV download refuses more rows than this (roadmap D6). */
export const TABLE_CSV_MAX_ROWS = 1_000_000;

export class TableCsvLimitError extends Error {
  constructor(readonly rows: number) {
    super(`too many rows for a CSV download: ${rows} > ${TABLE_CSV_MAX_ROWS}`);
    this.name = 'TableCsvLimitError';
  }
}

/** Rows [start, end) inside the range — the same search the charts use. */
export function rowWindow(
  ts: ArrayLike<number>,
  range: readonly [number, number] | null
): {start: number; end: number} {
  if (!range) return {start: 0, end: ts.length};
  const start = lowerBound(ts, range[0]);
  const end = Math.max(start, upperBound(ts, range[1]));
  return {start, end};
}

export interface LabelIndex {
  /** Indices into the `labels` array of the labels covering `ms`, by start time. */
  at(ms: number): readonly number[];
}

interface CoverableLabel {
  geometry: {start_ms: number; end_ms: number};
  isHidden: boolean;
}

/**
 * Index of the visible labels overlapping the window [from, to]. Only the rows
 * on screen are asked about, so the scan stays small (roadmap D5).
 */
export function labelsCovering(
  labels: readonly CoverableLabel[],
  from: number,
  to: number
): LabelIndex {
  const hits: number[] = [];
  labels.forEach((label, i) => {
    if (label.isHidden) return;
    const {start_ms, end_ms} = label.geometry;
    if (start_ms <= to && end_ms >= from) hits.push(i);
  });
  hits.sort(
    (a, b) => labels[a].geometry.start_ms - labels[b].geometry.start_ms || a - b
  );
  return {
    at(ms) {
      return hits.filter(i => {
        const {start_ms, end_ms} = labels[i].geometry;
        return start_ms <= ms && ms <= end_ms;
      });
    },
  };
}

/**
 * Selected rows a..b (either order) → a range, or an event for one row. The
 * shape matches what the chart's range and event tools create.
 */
export function selectionGeometry(
  ts: ArrayLike<number>,
  a: number,
  b: number
): TimeRangeGeometry {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return lo === hi
    ? {start_ms: ts[lo], end_ms: ts[lo], kind: 'event'}
    : {start_ms: ts[lo], end_ms: ts[hi]};
}

function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export interface TableCsvInput {
  ts: ArrayLike<number>;
  start: number;
  end: number;
  channels: readonly {
    name: string;
    values: Float64Array | readonly (string | null)[];
  }[];
  /** Class names of the labels covering row `i` (absolute index). */
  labelNames: (i: number) => readonly string[];
}

/**
 * CSV of rows [start, end): `timestamp` (ISO 8601 UTC), `ts_ms`, one column
 * per channel (missing = empty), `labels` joined with `;`. Throws
 * {@link TableCsvLimitError} above {@link TABLE_CSV_MAX_ROWS}.
 */
export function tableCsv({
  ts,
  start,
  end,
  channels,
  labelNames,
}: TableCsvInput): string {
  const rows = Math.max(0, end - start);
  if (rows > TABLE_CSV_MAX_ROWS) throw new TableCsvLimitError(rows);
  const lines: string[] = [
    ['timestamp', 'ts_ms', ...channels.map(c => c.name), 'labels']
      .map(csvField)
      .join(','),
  ];
  for (let i = start; i < end; i++) {
    const cells: string[] = [new Date(ts[i]).toISOString(), String(ts[i])];
    for (const c of channels) {
      const v = c.values[i];
      if (typeof v === 'number') cells.push(Number.isFinite(v) ? String(v) : '');
      else cells.push(v == null ? '' : csvField(v));
    }
    cells.push(csvField(labelNames(i).join(';')));
    lines.push(cells.join(','));
  }
  return lines.join('\n') + '\n';
}
