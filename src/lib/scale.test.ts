import {describe, expect, it} from 'vitest';

import {makeScale, niceTicks, tickStep} from '@/lib/scale';

describe('scale', () => {
  it('maps ms to px and back', () => {
    const s = makeScale(1000, 2000, 50, 500);
    expect(s.toX(1500)).toBe(300);
    expect(s.toMs(300)).toBe(1500);
  });

  it('picks a step for the density', () => {
    expect(tickStep(0, 3_600_000, 600)).toBe(15 * 60_000);
    expect(tickStep(0, 7 * 86_400_000, 700)).toBe(86_400_000);
  });

  it('aligns hourly ticks to local wall clock', () => {
    const from = Date.UTC(2026, 8, 1, 0, 30); // 09:30 in Seoul
    const ticks = niceTicks(from, from + 6 * 3_600_000, 400, 'Asia/Seoul');
    // Seoul is +9: local hours fall on UTC hours.
    for (const t of ticks) expect(t.ms % 3_600_000).toBe(0);
    const india = niceTicks(from, from + 6 * 3_600_000, 400, 'Asia/Kolkata');
    // India is +5:30: local hours fall on UTC half hours.
    for (const t of india) expect(t.ms % 3_600_000).toBe(1_800_000);
  });

  it('puts daily ticks on local midnight', () => {
    const from = Date.UTC(2026, 8, 1);
    const ticks = niceTicks(from, from + 7 * 86_400_000, 700, 'Asia/Seoul');
    expect(ticks.length).toBeGreaterThanOrEqual(6);
    for (const t of ticks) {
      expect(t.dayStart).toBe(true);
      expect((t.ms + 9 * 3_600_000) % 86_400_000).toBe(0);
    }
  });

  it('returns nothing for an empty range', () => {
    expect(niceTicks(5, 5, 100, 'UTC')).toEqual([]);
  });
});
