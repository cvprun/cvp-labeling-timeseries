/**
 * Min/max bucketing for drawing long series: each pixel-wide bucket keeps its
 * lowest and highest value, so spikes survive at any zoom (roadmap D7).
 */

export interface DownsampledSeries {
  x: Float64Array;
  y: Float64Array;
}

/** First index with ts[i] >= value (ts ascending). */
export function lowerBound(ts: ArrayLike<number>, value: number): number {
  let lo = 0;
  let hi = ts.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (ts[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** First index with ts[i] > value (ts ascending). */
export function upperBound(ts: ArrayLike<number>, value: number): number {
  let lo = 0;
  let hi = ts.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (ts[mid] <= value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Points (x = ms, y = value) for the range [from, to], at most two per bucket.
 * NaN values are dropped; a bucket with only NaN yields a NaN point so line
 * renderers break the path instead of bridging a gap.
 */
export function minMaxBuckets(
  ts: ArrayLike<number>,
  values: ArrayLike<number>,
  from: number,
  to: number,
  buckets: number
): DownsampledSeries {
  const start = Math.max(0, lowerBound(ts, from) - 1);
  const end = Math.min(ts.length, upperBound(ts, to) + 1);
  const count = end - start;
  if (count <= 0 || buckets <= 0)
    return {x: new Float64Array(0), y: new Float64Array(0)};
  if (count <= buckets * 2) {
    const x = new Float64Array(count);
    const y = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      x[i] = ts[start + i];
      y[i] = values[start + i];
    }
    return {x, y};
  }
  const xs: number[] = [];
  const ys: number[] = [];
  const span = (to - from) / buckets;
  let i = start;
  for (let b = 0; b < buckets && i < end; b++) {
    const edge = b === buckets - 1 ? Infinity : from + span * (b + 1);
    let minI = -1;
    let maxI = -1;
    let sawAny = false;
    const firstI = i;
    for (; i < end && ts[i] < edge; i++) {
      sawAny = true;
      const v = values[i];
      if (Number.isNaN(v)) continue;
      if (minI < 0 || v < values[minI]) minI = i;
      if (maxI < 0 || v > values[maxI]) maxI = i;
    }
    if (!sawAny) continue;
    if (minI < 0) {
      xs.push(ts[firstI]);
      ys.push(NaN);
    } else if (minI === maxI) {
      xs.push(ts[minI]);
      ys.push(values[minI]);
    } else {
      const [a, c] = minI < maxI ? [minI, maxI] : [maxI, minI];
      xs.push(ts[a], ts[c]);
      ys.push(values[a], values[c]);
    }
  }
  return {x: Float64Array.from(xs), y: Float64Array.from(ys)};
}

/** Finite min and max of values, or null when there are none. */
export function extent(values: ArrayLike<number>): [number, number] | null {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (Number.isNaN(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return Number.isFinite(min) ? [min, max] : null;
}

/**
 * Buckets several channels on one shared x axis (uPlot wants aligned data):
 * each bucket yields two x positions holding every channel's min and max in
 * the order they occurred. Ranges short enough are returned as-is.
 */
export function alignedBuckets(
  ts: ArrayLike<number>,
  channels: readonly ArrayLike<number>[],
  from: number,
  to: number,
  buckets: number
): {x: Float64Array; ys: Float64Array[]} {
  const start = Math.max(0, lowerBound(ts, from) - 1);
  const end = Math.min(ts.length, upperBound(ts, to) + 1);
  const count = end - start;
  if (count <= 0 || buckets <= 0) {
    return {x: new Float64Array(0), ys: channels.map(() => new Float64Array(0))};
  }
  if (count <= buckets * 2) {
    const x = new Float64Array(count);
    for (let i = 0; i < count; i++) x[i] = ts[start + i];
    const ys = channels.map(values => {
      const y = new Float64Array(count);
      for (let i = 0; i < count; i++) y[i] = values[start + i];
      return y;
    });
    return {x, ys};
  }
  const xs: number[] = [];
  const cols: number[][] = channels.map(() => []);
  const span = (to - from) / buckets;
  let i = start;
  for (let b = 0; b < buckets && i < end; b++) {
    const edge = b === buckets - 1 ? Infinity : from + span * (b + 1);
    const first = i;
    while (i < end && ts[i] < edge) i++;
    if (i === first) continue;
    const last = i - 1;
    xs.push(ts[first], ts[last] === ts[first] ? ts[first] + 1e-6 : ts[last]);
    channels.forEach((values, c) => {
      let minI = -1;
      let maxI = -1;
      for (let k = first; k <= last; k++) {
        const v = values[k];
        if (Number.isNaN(v)) continue;
        if (minI < 0 || v < values[minI]) minI = k;
        if (maxI < 0 || v > values[maxI]) maxI = k;
      }
      if (minI < 0) {
        cols[c].push(NaN, NaN);
      } else if (minI <= maxI) {
        cols[c].push(values[minI], values[maxI]);
      } else {
        cols[c].push(values[maxI], values[minI]);
      }
    });
  }
  return {x: Float64Array.from(xs), ys: cols.map(c => Float64Array.from(c))};
}
