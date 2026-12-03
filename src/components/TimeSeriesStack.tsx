import {useMemo} from 'react';

import {Eye} from 'lucide-react';

import Hint from '@/ui/Hint';
import TimeSeriesOverlay, {
  type OverlayClass,
  type OverlayCreate,
} from '@/components/TimeSeriesOverlay';
import TimeSeriesPlot, {type PlotArea} from '@/components/TimeSeriesPlot';
import {TS_STACK_HEADER_W as STACK_HEADER_W} from '@/constants/timeseries';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {extent} from '@/lib/downsample';
import {formatValue} from '@/lib/format';
import {makeScale, niceTicks} from '@/lib/scale';
import type {TsLabel, TsSelectMode, TsTool} from '@/store/timeseries-editor';

export interface StackChannel {
  name: string;
  color: string;
  values: Float64Array;
  unit?: string;
}

export interface TimeSeriesStackProps {
  ts: Float64Array;
  channels: StackChannel[];
  range: [number, number];
  bounds?: [number, number];
  /** Height available for the whole stack, px. */
  height: number;
  timeZone: string;
  formatTick: (ms: number, dayStart: boolean) => string;
  dark?: boolean;
  tool?: TsTool;
  labels?: readonly TsLabel[];
  classes?: readonly OverlayClass[];
  selectedIds?: readonly string[];
  cursorMs?: number | null;
  cursorLabel?: string;
  /** Plot area of the rows (all rows share it); reported by the first row. */
  area?: {left: number; width: number} | null;
  onArea?: (area: PlotArea) => void;
  onCursor?: (ms: number | null) => void;
  onCreate?: (geometry: OverlayCreate, channel?: string) => void;
  onChange?: (id: string, range: {start_ms: number; end_ms: number}) => void;
  onSelect?: (id: string | null, mode: TsSelectMode) => void;
  onZoomRange?: (from: number, to: number) => void;
  onResetView?: () => void;
  onZoom?: (ms: number, factor: number) => void;
  onPan?: (deltaMs: number) => void;
  onHideChannel?: (name: string) => void;
  /** 읽기 전용 미리보기(공식 데이터셋). 눈금자의 그리기 안내를 감춘다. */
  readOnly?: boolean;
}

const RULER_H = 26;
const MIN_ROW_H = 96;

/**
 * Stacked view (B): one chart row per channel on a shared time axis. A drag
 * inside a row labels that channel only; a drag on the ruler above labels
 * every channel (R2). Labels limited to other channels are dimmed in a row.
 */
export default function TimeSeriesStack({
  ts,
  channels,
  range,
  bounds,
  height,
  timeZone,
  formatTick,
  dark = false,
  tool = 'select',
  labels = [],
  classes = [],
  selectedIds = [],
  cursorMs = null,
  cursorLabel,
  area,
  onArea,
  onCursor,
  onCreate,
  onChange,
  onSelect,
  onZoomRange,
  onResetView,
  onZoom,
  onPan,
  onHideChannel,
  readOnly = false,
}: TimeSeriesStackProps) {
  const {t} = useEditorI18n();
  // One stable single-channel list per row, so a re-render (the cursor moves on
  // every pointer event) does not re-bucket every row's data.
  const rowChannels = useMemo(() => channels.map(c => [c]), [channels]);
  const rowH = Math.max(
    MIN_ROW_H,
    Math.floor((height - RULER_H) / Math.max(1, channels.length))
  );
  const allChannelLabels = labels.filter(l => !l.geometry.channels);
  const overlayCommon = {
    range,
    bounds,
    tool,
    classes,
    selectedIds,
    cursorMs,
    onCursor,
    onCreate,
    onChange,
    onSelect,
    onZoomRange,
    onResetView,
  };
  const ticks = area ? niceTicks(range[0], range[1], area.width, timeZone) : [];
  const rulerScale = area ? makeScale(range[0], range[1], 0, area.width) : null;

  return (
    <div className="flex h-full flex-col overflow-y-auto" data-testid="ts-stack">
      <div
        className="sticky top-0 z-10 flex shrink-0 border-b bg-card"
        style={{height: RULER_H}}
      >
        <div
          className="flex shrink-0 items-center px-3 text-[11px] text-muted-foreground"
          style={{width: STACK_HEADER_W}}
        >
          {readOnly ? null : t('annotate.ts.rulerHint')}
        </div>
        {area && rulerScale && (
          <div className="relative flex-1">
            <div
              className="absolute inset-y-0"
              style={{left: area.left, width: area.width}}
              data-testid="ts-ruler"
            >
              {ticks.map(tick => (
                <span
                  key={tick.ms}
                  className="pointer-events-none absolute top-1 whitespace-nowrap border-l pl-1 text-[10px] text-muted-foreground"
                  style={{left: rulerScale.toX(tick.ms)}}
                >
                  {formatTick(tick.ms, tick.dayStart)}
                </span>
              ))}
              <TimeSeriesOverlay
                {...overlayCommon}
                width={area.width}
                height={RULER_H}
                labels={allChannelLabels}
              />
            </div>
          </div>
        )}
      </div>
      {channels.map((channel, i) => {
        const e = extent(channel.values);
        return (
          <div
            key={channel.name}
            className="flex shrink-0 border-b last:border-b-0"
            style={{height: rowH}}
          >
            <div
              className="flex shrink-0 flex-col gap-0.5 border-r px-3 py-2"
              style={{width: STACK_HEADER_W}}
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{background: channel.color}}
                />
                <span className="min-w-0 flex-1 truncate font-mono text-xs font-medium">
                  {channel.name}
                </span>
                {onHideChannel && (
                  <Hint label={t('annotate.ts.hideChannel')}>
                    <button
                      type="button"
                      aria-label={`${t('annotate.ts.hideChannel')} ${channel.name}`}
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => onHideChannel(channel.name)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  </Hint>
                )}
              </div>
              {channel.unit && (
                <span className="text-[11px] text-muted-foreground">
                  {channel.unit}
                </span>
              )}
              {e && (
                <span className="font-mono text-[11px] text-muted-foreground">
                  {formatValue(e[0])} – {formatValue(e[1])}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <TimeSeriesPlot
                ts={ts}
                channels={rowChannels[i]}
                range={range}
                height={rowH - 1}
                normalize={false}
                showXAxis={i === channels.length - 1}
                timeZone={timeZone}
                formatTick={formatTick}
                dark={dark}
                ariaLabel={channel.name}
                onZoom={onZoom}
                onPan={onPan}
                onArea={i === 0 ? onArea : undefined}
              >
                {(rowArea: PlotArea) => (
                  <TimeSeriesOverlay
                    {...overlayCommon}
                    width={rowArea.width}
                    height={rowArea.height}
                    labels={labels}
                    channel={channel.name}
                    dimForeignChannels
                    cursorLabel={i === 0 ? cursorLabel : undefined}
                  />
                )}
              </TimeSeriesPlot>
            </div>
          </div>
        );
      })}
    </div>
  );
}
