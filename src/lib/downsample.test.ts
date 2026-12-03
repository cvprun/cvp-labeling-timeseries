import {describe, expect, it} from 'vitest';

import {alignedBuckets, extent, lowerBound, minMaxBuckets} from '@/lib/downsample';

describe('downsample', () => {
  it('finds lower bounds', () => {
    const ts = [0, 10, 20, 30];
    expect(lowerBound(ts, -1)).toBe(0);
    expect(lowerBound(ts, 10)).toBe(1);
    expect(lowerBound(ts, 11)).toBe(2);
    expect(lowerBound(ts, 99)).toBe(4);
  });

  it('keeps short ranges as-is', () => {
    const out = minMaxBuckets([0, 1, 2], [5, 6, 7], 0, 2, 10);
    expect(Array.from(out.y)).toEqual([5, 6, 7]);
  });

  it('keeps spikes as min/max per bucket', () => {
    const n = 1000;
    const ts = Array.from({length: n}, (_, i) => i);
    const values = ts.map(i => (i === 500 ? 100 : 1));
    const out = minMaxBuckets(ts, values, 0, n - 1, 10);
    expect(out.x.length).toBeLessThanOrEqual(20);
    expect(Math.max(...out.y)).toBe(100);
  });

  it('marks an all-missing bucket with NaN', () => {
    const ts = Array.from({length: 100}, (_, i) => i);
    const values = ts.map(i => (i < 50 ? NaN : i));
    const out = minMaxBuckets(ts, values, 0, 99, 4);
    expect(Number.isNaN(out.y[0])).toBe(true);
  });

  it('computes finite extents', () => {
    expect(extent([NaN, 3, -1])).toEqual([-1, 3]);
    expect(extent([NaN])).toBeNull();
  });
});

describe('alignedBuckets', () => {
  it('shares x across channels and keeps extremes', () => {
    const n = 1000;
    const ts = Array.from({length: n}, (_, i) => i);
    const a = ts.map(i => (i === 10 ? 50 : 0));
    const b = ts.map(i => (i === 990 ? -50 : 0));
    const out = alignedBuckets(ts, [a, b], 0, n - 1, 20);
    expect(out.x.length).toBe(40);
    expect(out.ys[0].length).toBe(40);
    expect(Math.max(...out.ys[0])).toBe(50);
    expect(Math.min(...out.ys[1])).toBe(-50);
  });

  it('returns raw points for short ranges', () => {
    const out = alignedBuckets([0, 1, 2, 3], [[1, 2, 3, 4]], 1, 2, 50);
    expect(Array.from(out.x)).toEqual([0, 1, 2, 3]);
  });
});
