import {useRef, useState, type PointerEvent} from 'react';

import {makeScale} from '@/lib/scale';
import {cn} from '@/ui/cn';
import type {TsLabel, TsSelectMode, TsTool} from '@/store/timeseries-editor';
import type {TimeRangeKind} from '@/types/timeseries';

export interface OverlayClass {
  id: string;
  name: string;
  color: string;
}

export interface OverlayCreate {
  start_ms: number;
  end_ms: number;
  kind: TimeRangeKind;
}

export interface TimeSeriesOverlayProps {
  /** Overlay box, CSS px (the plot area). */
  width: number;
  height: number;
  range: [number, number];
  /** Series span; drags are clamped into it. */
  bounds?: [number, number];
  tool?: TsTool;
  labels?: readonly TsLabel[];
  classes?: readonly OverlayClass[];
  selectedIds?: readonly string[];
  cursorMs?: number | null;
  cursorLabel?: string;
  /** Stack mode: the channel this row draws; new ranges are limited to it. */
  channel?: string;
  /** Show labels limited to other channels faintly (stack rows) instead of normally. */
  dimForeignChannels?: boolean;
  readOnly?: boolean;
  onCursor?: (ms: number | null) => void;
  onCreate?: (geometry: OverlayCreate, channel?: string) => void;
  onChange?: (id: string, range: {start_ms: number; end_ms: number}) => void;
  onSelect?: (id: string | null, mode: TsSelectMode) => void;
  onZoomRange?: (from: number, to: number) => void;
  onResetView?: () => void;
  className?: string;
}

const EDGE_PX = 5;
/** A press that moved less than this is a click. */
const CLICK_PX = 3;

type Drag =
  | {kind: 'draw' | 'zoom'; startX: number; x: number}
  | {kind: 'event'; startX: number; x: number}
  | {
      kind: 'move' | 'start' | 'end';
      id: string;
      startX: number;
      x: number;
      origin: {start_ms: number; end_ms: number};
    };

function modeOf(e: PointerEvent): TsSelectMode {
  if (e.metaKey || e.ctrlKey) return 'toggle';
  if (e.shiftKey) return 'add';
  return 'replace';
}

/**
 * Interactive layer over a time-series plot: label bands and event markers,
 * selection with resize/move handles, drawing ranges and events, drag-to-zoom
 * and the cursor line. Coordinates share the plot's
 * linear time scale, so bands sit exactly on the samples they cover.
 */
export default function TimeSeriesOverlay({
  width,
  height,
  range,
  bounds,
  tool = 'select',
  labels = [],
  classes = [],
  selectedIds = [],
  cursorMs = null,
  cursorLabel,
  channel,
  dimForeignChannels = false,
  readOnly = false,
  onCursor,
  onCreate,
  onChange,
  onSelect,
  onZoomRange,
  onResetView,
  className,
}: TimeSeriesOverlayProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const scale = makeScale(range[0], range[1], 0, width);
  const colorOf = new Map(classes.map(c => [c.id, c.color]));
  const nameOf = new Map(classes.map(c => [c.id, c.name]));
  const selected = new Set(selectedIds);
  const [lo, hi] = bounds ?? range;
  const clampMs = (ms: number) => Math.round(Math.min(hi, Math.max(lo, ms)));

  const xOf = (e: PointerEvent) => {
    const rect = boxRef.current?.getBoundingClientRect();
    return rect ? e.clientX - rect.left : 0;
  };

  const visible = labels.filter(l => !l.isHidden);

  /** Topmost label under x: edges first (resize), then bodies (move). */
  const hitTest = (x: number): {id: string; part: 'start' | 'end' | 'move'} | null => {
    for (let i = visible.length - 1; i >= 0; i--) {
      const l = visible[i];
      const x1 = scale.toX(l.geometry.start_ms);
      const x2 = scale.toX(l.geometry.end_ms);
      if (l.geometry.start_ms === l.geometry.end_ms) {
        if (Math.abs(x - x1) <= EDGE_PX) return {id: l.id, part: 'move'};
        continue;
      }
      if (Math.abs(x - x1) <= EDGE_PX) return {id: l.id, part: 'start'};
      if (Math.abs(x - x2) <= EDGE_PX) return {id: l.id, part: 'end'};
    }
    for (let i = visible.length - 1; i >= 0; i--) {
      const l = visible[i];
      if (x >= scale.toX(l.geometry.start_ms) && x <= scale.toX(l.geometry.end_ms)) {
        return {id: l.id, part: 'move'};
      }
    }
    return null;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const x = xOf(e);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (tool === 'time-zoom') {
      setDrag({kind: 'zoom', startX: x, x});
      return;
    }
    if (readOnly) {
      const hit = hitTest(x);
      onSelect?.(hit?.id ?? null, modeOf(e));
      return;
    }
    if (tool === 'range') {
      setDrag({kind: 'draw', startX: x, x});
      return;
    }
    if (tool === 'event') {
      setDrag({kind: 'event', startX: x, x});
      return;
    }
    const hit = hitTest(x);
    if (!hit) {
      onSelect?.(null, 'replace');
      return;
    }
    const label = visible.find(l => l.id === hit.id)!;
    onSelect?.(hit.id, modeOf(e));
    if (modeOf(e) !== 'replace' || label.isLocked) return;
    setDrag({
      kind: hit.part,
      id: hit.id,
      startX: x,
      x,
      origin: {start_ms: label.geometry.start_ms, end_ms: label.geometry.end_ms},
    });
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const x = xOf(e);
    onCursor?.(scale.toMs(Math.min(width, Math.max(0, x))));
    if (drag) setDrag({...drag, x});
  };

  const onPointerUp = () => {
    if (!drag) return;
    setDrag(null);
    const moved = Math.abs(drag.x - drag.startX) >= CLICK_PX;
    const a = clampMs(scale.toMs(drag.startX));
    const b = clampMs(scale.toMs(drag.x));
    if (drag.kind === 'zoom') {
      if (moved) onZoomRange?.(Math.min(a, b), Math.max(a, b));
      return;
    }
    if (drag.kind === 'draw') {
      if (moved)
        onCreate?.(
          {start_ms: Math.min(a, b), end_ms: Math.max(a, b), kind: 'range'},
          channel
        );
      return;
    }
    if (drag.kind === 'event') {
      onCreate?.({start_ms: b, end_ms: b, kind: 'event'}, channel);
      return;
    }
    if (
      !moved ||
      (drag.kind !== 'move' && drag.kind !== 'start' && drag.kind !== 'end')
    ) {
      return;
    }
    const next = draggedRange(drag);
    if (next) onChange?.(drag.id, next);
  };

  /** Where the dragged label would land if released now. */
  const draggedRange = (
    d: Extract<Drag, {id: string}>
  ): {start_ms: number; end_ms: number} | null => {
    const delta = scale.toMs(d.x) - scale.toMs(d.startX);
    const {start_ms, end_ms} = d.origin;
    if (d.kind === 'move') {
      const len = end_ms - start_ms;
      const start = Math.round(Math.min(hi - len, Math.max(lo, start_ms + delta)));
      return {start_ms: start, end_ms: start + len};
    }
    if (d.kind === 'start') {
      const start = clampMs(Math.min(end_ms, start_ms + delta));
      return {start_ms: start, end_ms};
    }
    const end = clampMs(Math.max(start_ms, end_ms + delta));
    return {start_ms, end_ms: end};
  };

  const preview =
    drag && (drag.kind === 'move' || drag.kind === 'start' || drag.kind === 'end')
      ? {id: drag.id, range: draggedRange(drag)}
      : null;

  return (
    <div
      ref={boxRef}
      data-testid="ts-overlay"
      className={cn(
        'absolute inset-0 touch-none select-none',
        tool === 'range' || tool === 'time-zoom'
          ? 'cursor-crosshair'
          : tool === 'event'
            ? 'cursor-cell'
            : 'cursor-default',
        className
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
      onPointerLeave={() => onCursor?.(null)}
      onDoubleClick={() => {
        if (tool === 'time-zoom') onResetView?.();
      }}
    >
      <svg
        width={width}
        height={height}
        className="pointer-events-none absolute inset-0 overflow-visible"
      >
        {visible.map(label => {
          const g =
            preview?.id === label.id && preview.range
              ? {...label.geometry, ...preview.range}
              : label.geometry;
          const x1 = scale.toX(g.start_ms);
          const x2 = scale.toX(g.end_ms);
          if (x2 < -EDGE_PX || x1 > width + EDGE_PX) return null;
          const color = colorOf.get(label.classId) ?? '#888888';
          const isSelected = selected.has(label.id);
          const foreign =
            dimForeignChannels &&
            !!label.geometry.channels &&
            !label.geometry.channels.includes(channel ?? '');
          const limited = !!label.geometry.channels && !dimForeignChannels;
          if (g.start_ms === g.end_ms) {
            return (
              <g key={label.id} data-testid="ts-event" opacity={foreign ? 0.25 : 1}>
                <line
                  x1={x1}
                  x2={x1}
                  y1={0}
                  y2={height}
                  stroke={color}
                  strokeWidth={isSelected ? 2 : 1.25}
                  strokeDasharray="3 3"
                />
                <path d={`M${x1} 2 L${x1 + 8} 6 L${x1} 10 Z`} fill={color} />
              </g>
            );
          }
          return (
            <g key={label.id} data-testid="ts-band" opacity={foreign ? 0.25 : 1}>
              <rect
                x={x1}
                y={0}
                width={Math.max(1, x2 - x1)}
                height={height}
                fill={color}
                fillOpacity={0.12}
              />
              <rect x={x1} y={0} width={Math.max(1, x2 - x1)} height={3} fill={color} />
              {limited && (
                <text x={x1 + 4} y={16} fill={color} fontSize={10} fontWeight={600}>
                  {`${nameOf.get(label.classId) ?? ''} · ${label.geometry.channels?.join(', ')}`}
                </text>
              )}
              {isSelected && (
                <>
                  <rect
                    x={x1}
                    y={0.75}
                    width={Math.max(1, x2 - x1)}
                    height={height - 1.5}
                    fill="none"
                    stroke={color}
                    strokeWidth={1.5}
                  />
                  <rect
                    x={x1 - 3}
                    y={height / 2 - 11}
                    width={6}
                    height={22}
                    rx={2}
                    fill="white"
                    stroke={color}
                    strokeWidth={1.5}
                  />
                  <rect
                    x={x2 - 3}
                    y={height / 2 - 11}
                    width={6}
                    height={22}
                    rx={2}
                    fill="white"
                    stroke={color}
                    strokeWidth={1.5}
                  />
                </>
              )}
            </g>
          );
        })}
        {drag && (drag.kind === 'draw' || drag.kind === 'zoom') && (
          <rect
            data-testid="ts-draft"
            x={Math.min(drag.startX, drag.x)}
            y={0}
            width={Math.abs(drag.x - drag.startX)}
            height={height}
            className={drag.kind === 'zoom' ? 'fill-foreground/10' : 'fill-primary/15'}
          />
        )}
        {cursorMs !== null && cursorMs >= range[0] && cursorMs <= range[1] && (
          <line
            x1={scale.toX(cursorMs)}
            x2={scale.toX(cursorMs)}
            y1={0}
            y2={height}
            className="stroke-foreground/70"
            strokeWidth={1}
          />
        )}
      </svg>
      {cursorLabel &&
        cursorMs !== null &&
        cursorMs >= range[0] &&
        cursorMs <= range[1] && (
          <div
            className="pointer-events-none absolute top-1 whitespace-nowrap rounded bg-foreground px-1.5 py-0.5 font-mono text-[11px] text-background"
            style={
              scale.toX(cursorMs) > width - 140
                ? {right: width - scale.toX(cursorMs) + 6}
                : {left: scale.toX(cursorMs) + 6}
            }
          >
            {cursorLabel}
          </div>
        )}
    </div>
  );
}
