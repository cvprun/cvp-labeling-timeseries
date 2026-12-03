/**
 * Helpers for `time_range` annotation geometry (§4.1 of the time-series
 * roadmap): validation, clamping and the fixed windows of the
 * window-classification mode.
 */
import type {TimeRangeGeometry} from '@/types/timeseries';

const KINDS = new Set(['range', 'event', 'window']);

/** Structural check of a stored geometry; `channels` must name known channels. */
export function isTimeRangeGeometry(
  value: unknown,
  channelNames?: readonly string[]
): value is TimeRangeGeometry {
  if (value === null || typeof value !== 'object') return false;
  const g = value as Record<string, unknown>;
  if (!Number.isInteger(g.start_ms) || !Number.isInteger(g.end_ms)) return false;
  if ((g.end_ms as number) < (g.start_ms as number)) return false;
  if (g.kind !== undefined && !KINDS.has(g.kind as string)) return false;
  if (g.score !== undefined && typeof g.score !== 'number') return false;
  if (g.source !== undefined && g.source !== 'manual' && g.source !== 'ai')
    return false;
  if (g.channels !== undefined) {
    if (!Array.isArray(g.channels) || g.channels.length === 0) return false;
    if (!g.channels.every(c => typeof c === 'string')) return false;
    if (channelNames && !g.channels.every(c => channelNames.includes(c as string))) {
      return false;
    }
  }
  return true;
}

/** Orders and clamps a dragged range into [min, max], rounded to whole ms. */
export function clampRange(
  a: number,
  b: number,
  min: number,
  max: number
): {start_ms: number; end_ms: number} {
  const lo = Math.max(min, Math.min(a, b));
  const hi = Math.min(max, Math.max(a, b));
  return {start_ms: Math.round(lo), end_ms: Math.round(Math.max(lo, hi))};
}

export function rangeDuration(
  g: Pick<TimeRangeGeometry, 'start_ms' | 'end_ms'>
): number {
  return g.end_ms - g.start_ms;
}

export function isEvent(g: TimeRangeGeometry): boolean {
  return g.kind === 'event' || g.start_ms === g.end_ms;
}

export interface TimeWindow {
  start_ms: number;
  end_ms: number;
}

/**
 * Full windows of `size` every `stride` from the series start. A series
 * shorter than one window yields a single window over the whole series.
 */
export function windowsOf(
  span: {start_ms: number; end_ms: number},
  size: number,
  stride: number
): TimeWindow[] {
  if (size <= 0 || stride <= 0 || span.end_ms < span.start_ms) return [];
  if (span.end_ms - span.start_ms < size) {
    return [{start_ms: span.start_ms, end_ms: span.end_ms}];
  }
  const out: TimeWindow[] = [];
  for (let s = span.start_ms; s + size <= span.end_ms; s += stride) {
    out.push({start_ms: s, end_ms: s + size});
  }
  return out;
}

/** True when two ranges share any instant. */
export function overlaps(
  a: Pick<TimeRangeGeometry, 'start_ms' | 'end_ms'>,
  b: Pick<TimeRangeGeometry, 'start_ms' | 'end_ms'>
): boolean {
  return a.start_ms <= b.end_ms && b.start_ms <= a.end_ms;
}

/**
 * Default window for the classification mode: at least 60 samples and at
 * least an hour, snapped up to one of the offered sizes.
 */
export function defaultWindowSize(
  intervalMs: number | null,
  options: readonly number[]
): number {
  const target = Math.max(60 * (intervalMs ?? 60_000), 3_600_000);
  return options.find(o => o >= target) ?? options[options.length - 1];
}

/** Stride choices for a window: the window itself, half and a quarter of it. */
export function strideOptions(windowMs: number): number[] {
  return [windowMs, Math.round(windowMs / 2), Math.round(windowMs / 4)];
}

/** Key identifying a window by its exact span. */
export function windowKey(w: {start_ms: number; end_ms: number}): string {
  return `${w.start_ms}:${w.end_ms}`;
}
