/**
 * Linear time scale for the editor's overlay layers, and wall-clock-aligned
 * ticks in the user's time zone (the chart and the overlays share these, so a
 * label band sits exactly on the line it labels — roadmap §4.11 #6).
 */
import {timeZoneOffsetMs, wallToUtc, zonedParts} from '@/lib/tz';

export interface TimeScale {
  from: number;
  to: number;
  /** Left edge of the plot area, px. */
  left: number;
  /** Plot area width, px. */
  width: number;
  toX(ms: number): number;
  toMs(x: number): number;
}

export function makeScale(
  from: number,
  to: number,
  left: number,
  width: number
): TimeScale {
  const span = Math.max(1, to - from);
  return {
    from,
    to,
    left,
    width,
    toX: ms => left + ((ms - from) / span) * width,
    toMs: x => from + ((x - left) / Math.max(1, width)) * span,
  };
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Nominal month — steps at or above it fall on the 1st of calendar months. */
const MONTH = 30 * DAY;

/** Candidate tick steps, finest first. */
export const TICK_STEPS: readonly number[] = [
  SECOND,
  5 * SECOND,
  15 * SECOND,
  30 * SECOND,
  MINUTE,
  5 * MINUTE,
  15 * MINUTE,
  30 * MINUTE,
  HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  DAY,
  2 * DAY,
  7 * DAY,
  MONTH,
  2 * MONTH,
  3 * MONTH,
  6 * MONTH,
  12 * MONTH,
];

export interface Tick {
  ms: number;
  /** A local midnight — the label shows the date. */
  dayStart: boolean;
}

/** Step that yields roughly one tick per `minGapPx`. */
export function tickStep(
  from: number,
  to: number,
  widthPx: number,
  minGapPx = 96
): number {
  const span = Math.max(1, to - from);
  const target = (span / Math.max(1, widthPx)) * minGapPx;
  return TICK_STEPS.find(s => s >= target) ?? TICK_STEPS[TICK_STEPS.length - 1];
}

function isDayStart(ms: number, timeZone: string): boolean {
  const p = zonedParts(ms, timeZone);
  return p.hour === 0 && p.minute === 0 && p.second === 0;
}

/** Ticks inside [from, to], aligned to wall-clock multiples in `timeZone`. */
export function niceTicks(
  from: number,
  to: number,
  widthPx: number,
  timeZone: string
): Tick[] {
  if (!(to > from)) return [];
  const step = tickStep(from, to, widthPx);
  const out: Tick[] = [];
  if (step < DAY) {
    const offset = timeZoneOffsetMs(from, timeZone);
    let t = Math.ceil((from + offset) / step) * step - offset;
    for (let guard = 0; t <= to && guard < 10_000; guard++, t += step) {
      if (t >= from) out.push({ms: t, dayStart: isDayStart(t, timeZone)});
    }
    return out;
  }
  if (step >= MONTH) return monthTicks(from, to, Math.round(step / MONTH), timeZone);
  const days = Math.round(step / DAY);
  const p = zonedParts(from, timeZone);
  for (let k = 0, guard = 0; guard < 10_000; k++, guard++) {
    const t = localMidnight(p.year, p.month, p.day + k, timeZone);
    if (t > to) break;
    if (t < from) continue;
    const day = zonedParts(t, timeZone);
    // Multi-day steps restart on the 1st of every month (1, 8, 15, 22, 29 → 1). A tick closer to the next
    // 1st than one step would crowd its label, so it is left out.
    if (days > 1) {
      if ((day.day - 1) % days !== 0) continue;
      const nextMonth = localMidnight(day.year, day.month + 1, 1, timeZone);
      if (nextMonth - t < days * DAY - HOUR) continue;
    }
    out.push({ms: t, dayStart: true});
  }
  return out;
}

/** Local midnight of a wall-clock date; day and month overflow roll over (day 32 → next month). */
function localMidnight(
  year: number,
  month: number,
  day: number,
  timeZone: string
): number {
  return wallToUtc({year, month, day, hour: 0, minute: 0, second: 0, ms: 0}, timeZone);
}

/** Ticks on the 1st of every `months`-th calendar month (January-aligned) inside [from, to]. */
function monthTicks(
  from: number,
  to: number,
  months: number,
  timeZone: string
): Tick[] {
  const out: Tick[] = [];
  const p = zonedParts(from, timeZone);
  for (let k = 0, guard = 0; guard < 10_000; k++, guard++) {
    const t = localMidnight(p.year, p.month + k, 1, timeZone);
    if (t > to) break;
    if (t < from) continue;
    if ((zonedParts(t, timeZone).month - 1) % months !== 0) continue;
    out.push({ms: t, dayStart: true});
  }
  return out;
}
