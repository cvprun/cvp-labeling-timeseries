import {useEffect, useMemo, useRef, useState, type ReactNode} from 'react';

import uPlot from 'uplot';

import 'uplot/dist/uPlot.min.css';

import {sysChartTheme} from '@/lib/chart-theme';
import {alignedBuckets, extent} from '@/lib/downsample';
import {niceTicks} from '@/lib/scale';
import {cn} from '@/ui/cn';

export interface PlotChannel {
  name: string;
  color: string;
  values: Float64Array;
}

/** Plot area inside the component box, CSS px. */
export interface PlotArea {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface TimeSeriesPlotProps {
  ts: Float64Array;
  channels: PlotChannel[];
  /** Visible range (UTC ms). */
  range: [number, number];
  height: number;
  /** Every channel on its own 0–1 scale; otherwise one shared axis. */
  normalize?: boolean;
  showXAxis?: boolean;
  timeZone: string;
  /** Tick label for an x tick. */
  formatTick: (ms: number, dayStart: boolean) => string;
  dark?: boolean;
  ariaLabel?: string;
  onCursor?: (ms: number | null) => void;
  onArea?: (area: PlotArea) => void;
  /** Zoom (factor < 1 = in) around `ms`, or pan by `deltaMs` with Shift. */
  onZoom?: (ms: number, factor: number) => void;
  onPan?: (deltaMs: number) => void;
  /** Layers drawn over the plot area (labels, handles, cursor); a function receives the area. */
  children?: ReactNode | ((area: PlotArea) => ReactNode);
  className?: string;
}

const Y_AXIS_SIZE = 52;
const X_AXIS_SIZE = 24;
const WHEEL_ZOOM = 1.2;
/** Room left above and below a value scale's data, as a share of its span (uPlot's default). */
const Y_PAD = 0.1;

/**
 * Series line width, CSS px: one device pixel. The bucketed data zigzags
 * between each pixel's min and max, and a stroke any wider than a device pixel
 * takes hundreds of ms to rasterize on such a path (on a GPU as well), so every
 * zoom step stalls.
 */
function lineWidth(): number {
  return 1 / (window.devicePixelRatio || 1);
}

/**
 * uPlot line chart of one or more channels over a controlled time range. The
 * data are min/max-bucketed to the plot width on every range change, so a
 * five-million-row series draws as fast as a short one (roadmap D7·D8). The
 * instance is rebuilt only when the channel set or layout changes.
 *
 * The value scales span each channel's whole series, so zooming and panning in
 * time stretch and move the lines without rescaling them.
 */
export default function TimeSeriesPlot({
  ts,
  channels,
  range,
  height,
  normalize = true,
  showXAxis = true,
  timeZone,
  formatTick,
  dark = false,
  ariaLabel,
  onCursor,
  onArea,
  onZoom,
  onPan,
  children,
  className,
}: TimeSeriesPlotProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const plotRef = useRef<uPlot | null>(null);
  const [area, setArea] = useState<PlotArea | null>(null);
  // Whole-series extent of each channel: what its value scale is fitted to.
  const extents = useMemo(() => channels.map(c => extent(c.values)), [channels]);
  const latest = useRef({
    ts,
    channels,
    extents,
    range,
    timeZone,
    formatTick,
    onCursor,
    onArea,
    onZoom,
    onPan,
  });

  useEffect(() => {
    latest.current = {
      ts,
      channels,
      extents,
      range,
      timeZone,
      formatTick,
      onCursor,
      onArea,
      onZoom,
      onPan,
    };
  });

  const signature = [
    channels.map(c => `${c.name}:${c.color}`).join('|'),
    normalize,
    showXAxis,
    height,
    dark,
  ].join('/');

  // Build the chart.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const theme = sysChartTheme(dark);
    const specs = latest.current.channels;

    const reportArea = (u: uPlot) => {
      const ratio = window.devicePixelRatio || 1;
      const next = {
        left: u.bbox.left / ratio,
        top: u.bbox.top / ratio,
        width: u.bbox.width / ratio,
        height: u.bbox.height / ratio,
      };
      setArea(next);
      latest.current.onArea?.(next);
    };

    // The x ticks of the range being drawn, at the plot's width.
    const xTicks = (u: uPlot) => {
      const [from, to] = latest.current.range;
      return niceTicks(
        from,
        to,
        u.bbox.width / (window.devicePixelRatio || 1),
        latest.current.timeZone
      );
    };

    // The device pixel ratio changes with browser zoom or another display, and
    // uPlot resizes when it does: keep the lines one device pixel wide.
    const syncLineWidth = (u: uPlot) => {
      const width = lineWidth();
      for (let i = 1; i < u.series.length; i++) u.series[i].width = width;
    };

    const scales: uPlot.Scales = {
      x: {
        time: false,
        auto: false,
        range: () => [latest.current.range[0], latest.current.range[1]],
      },
    };
    // A value scale covers the whole series of its channel (`only`), or of every
    // channel on the shared axis. uPlot's own fit follows the points inside the
    // view: zoomed in to a few points, one of them leaving the view on a zoom step
    // rescales every line at once, and the lines to the points outside run off
    // the plot.
    const yRange = (only?: number): uPlot.Range.MinMax => {
      let min = Infinity;
      let max = -Infinity;
      latest.current.extents.forEach((e, i) => {
        if (!e || (only !== undefined && i !== only)) return;
        min = Math.min(min, e[0]);
        max = Math.max(max, e[1]);
      });
      return min <= max ? uPlot.rangeNum(min, max, Y_PAD, true) : [null, null];
    };
    specs.forEach((_, i) => {
      if (normalize) scales[`y${i}`] = {auto: true, range: () => yRange(i)};
      else if (i === 0) scales.y = {auto: true, range: () => yRange()};
    });

    const plot = new uPlot(
      {
        width: host.clientWidth || 600,
        height,
        legend: {show: false},
        padding: [8, 8, showXAxis ? 0 : 4, 0],
        cursor: {
          drag: {x: false, y: false, setScale: false},
          points: {show: false},
          y: false,
        },
        scales,
        axes: [
          {
            show: showXAxis,
            size: X_AXIS_SIZE,
            stroke: theme.axis,
            grid: {stroke: theme.grid, width: 1},
            ticks: {show: false},
            splits: u => xTicks(u).map(t => t.ms),
            // The labels read `dayStart` from the same tick list, built once per
            // redraw. Time-zone lookups are slow, and this runs on every zoom step.
            values: (u, splits) => {
              const dayStart = new Map(xTicks(u).map(t => [t.ms, t.dayStart]));
              return splits.map(ms =>
                latest.current.formatTick(ms, dayStart.get(ms) ?? false)
              );
            },
          },
          {
            scale: normalize ? 'y0' : 'y',
            size: Y_AXIS_SIZE,
            stroke: theme.axis,
            grid: {stroke: theme.grid, width: 1},
            ticks: {show: false},
          },
        ],
        series: [
          {},
          ...specs.map((spec, i) => ({
            label: spec.name,
            scale: normalize ? `y${i}` : 'y',
            stroke: spec.color,
            width: lineWidth(),
            spanGaps: false,
            points: {show: false},
          })),
        ],
        hooks: {
          ready: [reportArea],
          setSize: [syncLineWidth, reportArea],
          setCursor: [
            u => {
              const left = u.cursor.left;
              latest.current.onCursor?.(
                left == null || left < 0 ? null : u.posToVal(left, 'x')
              );
            },
          ],
        },
      },
      [[], ...specs.map(() => [])] as unknown as uPlot.AlignedData,
      host
    );
    plotRef.current = plot;

    const ro = new ResizeObserver(entries => {
      const width = Math.floor(entries[0]?.contentRect.width ?? 0);
      if (width > 0 && width !== plot.width) plot.setSize({width, height});
    });
    ro.observe(host);

    return () => {
      ro.disconnect();
      plot.destroy();
      plotRef.current = null;
    };
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps -- rebuilt only when the layout changes

  // Feed data for the visible range.
  const [from, to] = range;
  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    const buckets = Math.max(
      50,
      Math.floor(plot.bbox.width / (window.devicePixelRatio || 1))
    );
    const {x, ys} = alignedBuckets(
      ts,
      channels.map(c => c.values),
      from,
      to,
      buckets
    );
    plot.setData([x, ...ys] as unknown as uPlot.AlignedData, true);
  }, [ts, channels, from, to, signature, area?.width]);

  // Wheel: zoom around the pointer, Shift pans. Non-passive so the page does not scroll.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const onWheel = (e: WheelEvent) => {
      const plot = plotRef.current;
      const {range: r, onZoom: zoom, onPan: pan} = latest.current;
      if (!plot || (!zoom && !pan)) return;
      e.preventDefault();
      const rect = plot.over.getBoundingClientRect();
      const span = r[1] - r[0];
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        const delta = e.shiftKey ? e.deltaY || e.deltaX : e.deltaX;
        pan?.((delta / Math.max(1, rect.width)) * span);
        return;
      }
      const ms = r[0] + ((e.clientX - rect.left) / Math.max(1, rect.width)) * span;
      zoom?.(ms, e.deltaY > 0 ? WHEEL_ZOOM : 1 / WHEEL_ZOOM);
    };
    wrap.addEventListener('wheel', onWheel, {passive: false});
    return () => wrap.removeEventListener('wheel', onWheel);
  }, []);

  return (
    <div
      ref={wrapRef}
      role="img"
      aria-label={ariaLabel}
      className={cn('relative w-full', className)}
      style={{height}}
    >
      <div ref={hostRef} className="absolute inset-0" />
      {area && children && (
        <div
          className="absolute"
          style={{
            left: area.left,
            top: area.top,
            width: area.width,
            height: area.height,
          }}
        >
          {typeof children === 'function' ? children(area) : children}
        </div>
      )}
    </div>
  );
}
