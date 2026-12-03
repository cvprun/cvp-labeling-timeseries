import {useMemo, useRef, useState, type PointerEvent} from 'react';

import {minMaxBuckets} from '@/lib/downsample';
import {cn} from '@/ui/cn';

export interface OverviewBand {
  start_ms: number;
  end_ms: number;
  color: string;
}

export interface TimeSeriesOverviewProps {
  ts?: ArrayLike<number>;
  /** The channel drawn as the overview line. */
  values?: ArrayLike<number>;
  bounds?: [number, number] | null;
  range?: [number, number] | null;
  bands?: readonly OverviewBand[];
  height?: number;
  label?: string;
  onRangeChange?: (from: number, to: number) => void;
  className?: string;
}

const VIEW_W = 1000;
const HANDLE_PX = 6;

type Drag = {kind: 'move' | 'start' | 'end'; originMs: number; range: [number, number]};

/**
 * Whole-series minimap with a brush for the visible range: drag the brush to
 * move, its edges to resize, click outside it to jump there.
 */
export default function TimeSeriesOverview({
  ts,
  values,
  bounds,
  range,
  bands = [],
  height = 44,
  label,
  onRangeChange,
  className,
}: TimeSeriesOverviewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  const line = useMemo(() => {
    if (!ts || !values || !bounds || ts.length === 0) return '';
    const [from, to] = bounds;
    const {x, y} = minMaxBuckets(ts, values, from, to, VIEW_W / 2);
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of y) {
      if (Number.isNaN(v)) continue;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    if (!Number.isFinite(lo)) return '';
    const span = hi - lo || 1;
    let d = '';
    let pen = false;
    for (let i = 0; i < x.length; i++) {
      if (Number.isNaN(y[i])) {
        pen = false;
        continue;
      }
      const px = ((x[i] - from) / Math.max(1, to - from)) * VIEW_W;
      const py = 4 + (1 - (y[i] - lo) / span) * (height - 14);
      d += `${pen ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`;
      pen = true;
    }
    return d;
  }, [ts, values, bounds, height]);

  if (!bounds) return null;
  const [lo, hi] = bounds;
  const span = Math.max(1, hi - lo);
  const toX = (ms: number) => ((ms - lo) / span) * VIEW_W;
  const brush = range ?? bounds;

  const msAt = (clientX: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return lo;
    return lo + ((clientX - rect.left) / rect.width) * span;
  };
  const pxPerMs = () => {
    const rect = svgRef.current?.getBoundingClientRect();
    return rect && rect.width > 0 ? rect.width / span : 1;
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!onRangeChange) return;
    const ms = msAt(e.clientX);
    const edge = HANDLE_PX / pxPerMs();
    const current: [number, number] = [brush[0], brush[1]];
    let kind: Drag['kind'];
    if (Math.abs(ms - current[0]) <= edge) kind = 'start';
    else if (Math.abs(ms - current[1]) <= edge) kind = 'end';
    else if (ms > current[0] && ms < current[1]) kind = 'move';
    else {
      const half = (current[1] - current[0]) / 2;
      onRangeChange(ms - half, ms + half);
      kind = 'move';
      current[0] = ms - half;
      current[1] = ms + half;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag({kind, originMs: ms, range: current});
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag || !onRangeChange) return;
    const delta = msAt(e.clientX) - drag.originMs;
    const [a, b] = drag.range;
    if (drag.kind === 'move') onRangeChange(a + delta, b + delta);
    else if (drag.kind === 'start') onRangeChange(Math.min(a + delta, b - 1), b);
    else onRangeChange(a, Math.max(b + delta, a + 1));
  };

  const endDrag = () => setDrag(null);

  return (
    <svg
      ref={svgRef}
      role="slider"
      aria-label={label}
      aria-valuemin={lo}
      aria-valuemax={hi}
      aria-valuenow={brush[0]}
      viewBox={`0 0 ${VIEW_W} ${height}`}
      preserveAspectRatio="none"
      className={cn(
        'block w-full touch-none select-none',
        onRangeChange && 'cursor-pointer',
        className
      )}
      style={{height}}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <path
        d={line}
        fill="none"
        className="stroke-muted-foreground"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      {bands.map((band, i) => (
        <rect
          key={i}
          x={toX(band.start_ms)}
          y={height - 5}
          width={Math.max(1, toX(band.end_ms) - toX(band.start_ms))}
          height={4}
          fill={band.color}
        />
      ))}
      <rect
        x={0}
        y={0}
        width={Math.max(0, toX(brush[0]))}
        height={height}
        className="fill-foreground/5"
      />
      <rect
        x={toX(brush[1])}
        y={0}
        width={Math.max(0, VIEW_W - toX(brush[1]))}
        height={height}
        className="fill-foreground/5"
      />
      <rect
        x={toX(brush[0])}
        y={1}
        width={Math.max(1, toX(brush[1]) - toX(brush[0]))}
        height={height - 2}
        rx={3}
        fill="none"
        className="stroke-foreground"
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
