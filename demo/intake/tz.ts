/**
 * Time-zone arithmetic for time-series timestamps — converting a wall-clock
 * reading in an IANA zone to UTC milliseconds and back. This is computation,
 * not display: rendering still goes through `useFormatDateTime`.
 */

export interface WallParts {
  year: number;
  /** 1-12 */
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  ms: number;
}

const FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let fmt = FORMATTERS.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    FORMATTERS.set(timeZone, fmt);
  }
  return fmt;
}

/** True when the runtime knows this IANA zone name. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    formatterFor(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** Wall-clock parts of a UTC instant as seen in `timeZone`. */
export function zonedParts(utcMs: number, timeZone: string): WallParts {
  const parts = formatterFor(timeZone).formatToParts(new Date(utcMs));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find(p => p.type === type)?.value ?? 0);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour') % 24,
    minute: get('minute'),
    second: get('second'),
    ms: ((utcMs % 1000) + 1000) % 1000,
  };
}

/** Offset of `timeZone` from UTC at an instant (wall − utc), in ms. */
export function timeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const p = zonedParts(utcMs, timeZone);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.ms);
  return wall - utcMs;
}

/**
 * UTC instant of a wall-clock reading in `timeZone`. Ambiguous readings (DST
 * fall-back) resolve to the earlier instant; skipped readings (spring-forward)
 * shift forward by the gap, matching what most loggers record.
 */
export function wallToUtc(p: WallParts, timeZone: string): number {
  const guess = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.ms);
  if (timeZone === 'UTC') return guess;
  const first = timeZoneOffsetMs(guess, timeZone);
  const utc = guess - first;
  const second = timeZoneOffsetMs(utc, timeZone);
  return second === first ? utc : guess - second;
}
