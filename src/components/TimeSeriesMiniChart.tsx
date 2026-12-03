import {useMemo} from 'react';

import {extent, minMaxBuckets} from '@/lib/downsample';
import {cn} from '@/ui/cn';

export interface MiniChartSeries {
  /** UTC ms, ascending. */
  ts: ArrayLike<number>;
  values: ArrayLike<number>;
  color: string;
}

export interface TimeSeriesMiniChartProps {
  series?: MiniChartSeries[];
  /** Visible range; defaults to the span of the first series. */
  from?: number;
  to?: number;
  /** Scale every series to its own min/max (default) instead of one shared axis. */
  normalize?: boolean;
  /** CSS height; the width follows the container. */
  height?: number;
  className?: string;
  ariaLabel?: string;
}

const VIEW_W = 400;
const PAD = 2;

function pathOf(
  x: Float64Array,
  y: Float64Array,
  from: number,
  to: number,
  lo: number,
  hi: number,
  h: number
): string {
  let d = '';
  let pen = false;
  const sx = (VIEW_W - PAD * 2) / Math.max(1, to - from);
  const sy = (h - PAD * 2) / Math.max(1e-12, hi - lo);
  for (let i = 0; i < x.length; i++) {
    if (Number.isNaN(y[i])) {
      pen = false;
      continue;
    }
    const px = PAD + (x[i] - from) * sx;
    const py = h - PAD - (y[i] - lo) * sy;
    d += `${pen ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`;
    pen = true;
  }
  return d;
}

/** A small, static line chart (sparkline) — cards, previews, thumbnails. */
export default function TimeSeriesMiniChart({
  series = [],
  from,
  to,
  normalize = true,
  height = 64,
  className,
  ariaLabel,
}: TimeSeriesMiniChartProps) {
  const paths = useMemo(() => {
    const first = series[0];
    if (!first || first.ts.length === 0) return [];
    const start = from ?? first.ts[0];
    const end = to ?? first.ts[first.ts.length - 1];
    const sampled = series.map(s => ({
      color: s.color,
      ...minMaxBuckets(s.ts, s.values, start, end, VIEW_W / 2),
    }));
    const shared = normalize
      ? null
      : sampled.reduce<[number, number] | null>((acc, s) => {
          const e = extent(s.y);
          if (!e) return acc;
          return acc ? [Math.min(acc[0], e[0]), Math.max(acc[1], e[1])] : e;
        }, null);
    return sampled.map(s => {
      const [lo, hi] = shared ?? extent(s.y) ?? [0, 1];
      const pad = (hi - lo) * 0.08 || 1;
      return {
        color: s.color,
        d: pathOf(s.x, s.y, start, end, lo - pad, hi + pad, height),
      };
    });
  }, [series, from, to, normalize, height]);

  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      viewBox={`0 0 ${VIEW_W} ${height}`}
      preserveAspectRatio="none"
      className={cn('block w-full', className)}
      style={{height}}
    >
      {paths.map((p, i) => (
        <path
          key={i}
          d={p.d}
          fill="none"
          stroke={p.color}
          strokeWidth={1.25}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
