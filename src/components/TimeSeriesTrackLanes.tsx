import {makeScale} from '@/lib/scale';
import {cn} from '@/ui/cn';
import type {TsLabel, TsSelectMode} from '@/store/timeseries-editor';

import type {OverlayClass} from '@/components/TimeSeriesOverlay';

export interface TimeSeriesTrackLanesProps {
  /** Plot area offset and width, so bars line up with the chart above. */
  left: number;
  width: number;
  range: [number, number];
  classes?: readonly OverlayClass[];
  labels?: readonly TsLabel[];
  selectedIds?: readonly string[];
  cursorMs?: number | null;
  onSelect?: (id: string, mode: TsSelectMode) => void;
  className?: string;
}

const LANE_H = 22;
const BAR_H = 16;

/**
 * One lane per class under the chart — every label of the class as a bar on
 * the same time axis (like the video timeline's tracks). Clicking a bar selects
 * the label.
 */
export default function TimeSeriesTrackLanes({
  left,
  width,
  range,
  classes = [],
  labels = [],
  selectedIds = [],
  cursorMs = null,
  onSelect,
  className,
}: TimeSeriesTrackLanesProps) {
  const scale = makeScale(range[0], range[1], left, width);
  const selected = new Set(selectedIds);
  const lanes = classes.filter(c =>
    labels.some(l => l.classId === c.id && !l.isHidden)
  );
  if (lanes.length === 0) return null;
  const height = lanes.length * LANE_H + 4;
  const clipX = (x: number) => Math.min(left + width, Math.max(left, x));

  return (
    <svg
      width="100%"
      height={height}
      className={cn('block select-none', className)}
      data-testid="ts-lanes"
    >
      {lanes.map((c, row) => {
        const y = 2 + row * LANE_H;
        return (
          <g key={c.id}>
            <line
              x1={0}
              x2="100%"
              y1={y + LANE_H}
              y2={y + LANE_H}
              className="stroke-border"
            />
            <text x={4} y={y + 15} className="fill-muted-foreground" fontSize={11}>
              {c.name.length > 8 ? `${c.name.slice(0, 7)}…` : c.name}
            </text>
            {labels
              .filter(l => l.classId === c.id && !l.isHidden)
              .map(l => {
                const x1 = clipX(scale.toX(l.geometry.start_ms));
                const x2 = clipX(scale.toX(l.geometry.end_ms));
                if (x2 < left || x1 > left + width) return null;
                const isEvent = l.geometry.start_ms === l.geometry.end_ms;
                return (
                  <rect
                    key={l.id}
                    role="button"
                    aria-label={c.name}
                    aria-pressed={selected.has(l.id)}
                    x={isEvent ? x1 - 3 : x1}
                    y={y + (LANE_H - BAR_H) / 2}
                    width={isEvent ? 6 : Math.max(3, x2 - x1)}
                    height={BAR_H}
                    rx={3}
                    fill={c.color}
                    fillOpacity={selected.has(l.id) ? 1 : 0.75}
                    stroke={selected.has(l.id) ? 'currentColor' : 'none'}
                    className="cursor-pointer text-foreground"
                    onClick={e =>
                      onSelect?.(
                        l.id,
                        e.metaKey || e.ctrlKey
                          ? 'toggle'
                          : e.shiftKey
                            ? 'add'
                            : 'replace'
                      )
                    }
                  />
                );
              })}
          </g>
        );
      })}
      {cursorMs !== null && cursorMs >= range[0] && cursorMs <= range[1] && (
        <line
          x1={scale.toX(cursorMs)}
          x2={scale.toX(cursorMs)}
          y1={0}
          y2={height}
          className="stroke-foreground/60"
          pointerEvents="none"
        />
      )}
    </svg>
  );
}
