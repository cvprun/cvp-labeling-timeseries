import {describe, expect, it} from 'vitest';

import {
  clampRange,
  defaultWindowSize,
  isEvent,
  isTimeRangeGeometry,
  overlaps,
  windowKey,
  windowsOf,
} from '@/lib/geometry';

describe('time_range geometry', () => {
  it('validates shape', () => {
    expect(isTimeRangeGeometry({start_ms: 1, end_ms: 2})).toBe(true);
    expect(isTimeRangeGeometry({start_ms: 2, end_ms: 1})).toBe(false);
    expect(isTimeRangeGeometry({start_ms: 1.5, end_ms: 2})).toBe(false);
    expect(isTimeRangeGeometry({start_ms: 1, end_ms: 2, kind: 'bogus'})).toBe(false);
    expect(isTimeRangeGeometry({start_ms: 1, end_ms: 2, channels: []})).toBe(false);
    expect(
      isTimeRangeGeometry({start_ms: 1, end_ms: 2, channels: ['a']}, ['a', 'b'])
    ).toBe(true);
    expect(isTimeRangeGeometry({start_ms: 1, end_ms: 2, channels: ['z']}, ['a'])).toBe(
      false
    );
  });

  it('clamps and orders a drag', () => {
    expect(clampRange(50, 10, 0, 40)).toEqual({start_ms: 10, end_ms: 40});
    expect(clampRange(-5, -1, 0, 40)).toEqual({start_ms: 0, end_ms: 0});
  });

  it('recognizes events and overlap', () => {
    expect(isEvent({start_ms: 3, end_ms: 3})).toBe(true);
    expect(overlaps({start_ms: 0, end_ms: 5}, {start_ms: 5, end_ms: 9})).toBe(true);
    expect(overlaps({start_ms: 0, end_ms: 4}, {start_ms: 5, end_ms: 9})).toBe(false);
  });

  it('builds full windows only', () => {
    expect(windowsOf({start_ms: 0, end_ms: 25}, 10, 10)).toEqual([
      {start_ms: 0, end_ms: 10},
      {start_ms: 10, end_ms: 20},
    ]);
    expect(windowsOf({start_ms: 0, end_ms: 20}, 10, 5)).toHaveLength(3);
    expect(windowsOf({start_ms: 0, end_ms: 4}, 10, 10)).toEqual([
      {start_ms: 0, end_ms: 4},
    ]);
    expect(windowsOf({start_ms: 0, end_ms: 4}, 0, 10)).toEqual([]);
  });

  it('picks a default window size', () => {
    const opts = [60_000, 3_600_000, 21_600_000];
    expect(defaultWindowSize(60_000, opts)).toBe(3_600_000);
    expect(defaultWindowSize(600_000, opts)).toBe(21_600_000);
    expect(defaultWindowSize(86_400_000, opts)).toBe(21_600_000);
    expect(windowKey({start_ms: 1, end_ms: 2})).toBe('1:2');
  });
});
