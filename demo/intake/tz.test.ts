import {describe, expect, it} from 'vitest';

import {isValidTimeZone, timeZoneOffsetMs, wallToUtc, zonedParts} from '~/intake/tz';

describe('tz', () => {
  it('converts a Seoul wall time to UTC', () => {
    const utc = wallToUtc(
      {year: 2026, month: 9, day: 1, hour: 9, minute: 0, second: 0, ms: 0},
      'Asia/Seoul'
    );
    expect(new Date(utc).toISOString()).toBe('2026-09-01T00:00:00.000Z');
  });

  it('round-trips wall parts', () => {
    const utc = Date.UTC(2026, 2, 8, 12, 30, 15, 250);
    const parts = zonedParts(utc, 'America/New_York');
    expect(wallToUtc(parts, 'America/New_York')).toBe(utc);
  });

  it('reports the DST offset', () => {
    expect(timeZoneOffsetMs(Date.UTC(2026, 6, 1), 'America/New_York')).toBe(
      -4 * 3600_000
    );
    expect(timeZoneOffsetMs(Date.UTC(2026, 0, 1), 'America/New_York')).toBe(
      -5 * 3600_000
    );
  });

  it('treats UTC as identity and rejects unknown zones', () => {
    const p = {year: 2026, month: 1, day: 2, hour: 3, minute: 4, second: 5, ms: 6};
    expect(wallToUtc(p, 'UTC')).toBe(Date.UTC(2026, 0, 2, 3, 4, 5, 6));
    expect(isValidTimeZone('Asia/Seoul')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });
});
