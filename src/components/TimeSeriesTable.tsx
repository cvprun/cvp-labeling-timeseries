import {
  type Ref,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';

import {useVirtualizer} from '@tanstack/react-virtual';
import {X} from 'lucide-react';

import {Button} from '@/ui/button';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {lowerBound} from '@/lib/downsample';
import {formatValue} from '@/lib/format';
import {labelsCovering, rowWindow, selectionGeometry} from '@/lib/table';
import {cn} from '@/ui/cn';
import type {TsLabel} from '@/store/timeseries-editor';
import type {TimeRangeGeometry} from '@/types/timeseries';

export interface TimeSeriesTableColumn {
  name: string;
  unit?: string;
  color?: string;
  values: Float64Array | readonly (string | null)[];
}

export interface TimeSeriesTableProps {
  ts: Float64Array;
  columns: readonly TimeSeriesTableColumn[];
  /** Visible range; null shows every row. */
  range: readonly [number, number] | null;
  labels: readonly TsLabel[];
  classes: readonly {id: string; name: string; color: string}[];
  cursorMs: number | null;
  formatTime: (ms: number) => string;
  onCursor?: (ms: number) => void;
  /** Class a range made from the selection gets (tints the selection). */
  activeClass?: {name: string; color: string} | null;
  /** The selected rows changed (null = none). The page labels them with a class key. */
  onSelectionChange?: (selection: TableSelection | null) => void;
  /** The selection bar's "create range" button. */
  onCreateLabel?: (geometry: TimeRangeGeometry) => void;
  ref?: Ref<TimeSeriesTableHandle>;
  className?: string;
}

export interface TableSelection {
  rows: number;
  /** A range, or an event for one row. */
  geometry: TimeRangeGeometry;
}

export interface TimeSeriesTableHandle {
  clearSelection(): void;
}

interface Selection {
  anchor: number;
  focus: number;
  /** The range the row indices were picked in; another range drops them. */
  range: TimeSeriesTableProps['range'];
}

const ROW_HEIGHT = 32;
/** Label chips shown before collapsing the rest into `+n`. */
const MAX_CHIPS = 2;

/** Index of the row nearest to `ms`. */
function nearestRow(ts: Float64Array, ms: number): number {
  const i = lowerBound(ts, ms);
  if (i <= 0) return 0;
  if (i >= ts.length) return ts.length - 1;
  return ms - ts[i - 1] <= ts[i] - ms ? i - 1 : i;
}

/**
 * Table view of the time-series editor: one row per timestamp inside the
 * visible range, one column per channel, and the labels covering each row.
 * Rows are virtualized; the label lookup runs only for the rows on screen.
 * Design: docs/plans/time-series-table-view-roadmap.md §4.2.
 */
export default function TimeSeriesTable({
  ts,
  columns,
  range,
  labels,
  classes,
  cursorMs,
  formatTime,
  onCursor,
  activeClass = null,
  onSelectionChange,
  onCreateLabel,
  ref,
  className,
}: TimeSeriesTableProps) {
  const {t} = useEditorI18n();
  const scrollRef = useRef<HTMLDivElement>(null);
  const {start, end} = useMemo(() => rowWindow(ts, range), [ts, range]);
  const count = end - start;
  const classById = useMemo(() => new Map(classes.map(c => [c.id, c])), [classes]);

  // The virtualizer's values stay inside this file (no memo()'d children).
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 20,
  });
  const items = virtualizer.getVirtualItems();

  const cursorRow =
    cursorMs === null || ts.length === 0 ? -1 : nearestRow(ts, cursorMs);

  // Scroll the cursor row into view when the cursor comes from outside (the
  // chart, or opening the table). A click inside the table already shows its
  // row, and scrolling it to the center would make it jump (roadmap D2).
  const ownCursorRef = useRef<number | null>(null);
  useEffect(() => {
    if (cursorMs === null) return;
    if (ownCursorRef.current === cursorMs) return;
    const row = nearestRow(ts, cursorMs);
    if (row < start || row >= end) return;
    const visible = virtualizer.range;
    const local = row - start;
    if (visible && local >= visible.startIndex && local <= visible.endIndex) return;
    virtualizer.scrollToIndex(local, {align: 'center'});
  }, [cursorMs, ts, start, end, virtualizer]);

  const moveCursor = (i: number) => {
    ownCursorRef.current = ts[i];
    onCursor?.(ts[i]);
  };

  // Row selection (roadmap D3): local state, dropped when the range moves
  // because its row indices would point at other times (pitfall 6).
  const [selection, setSelection] = useState<Selection | null>(null);
  const sel = selection && selection.range === range ? selection : null;
  const selLo = sel ? Math.min(sel.anchor, sel.focus) : -1;
  const selHi = sel ? Math.max(sel.anchor, sel.focus) : -1;
  useImperativeHandle(ref, () => ({clearSelection: () => setSelection(null)}), []);

  const onSelectionChangeRef = useRef(onSelectionChange);
  onSelectionChangeRef.current = onSelectionChange;
  useEffect(() => {
    onSelectionChangeRef.current?.(
      selLo < 0
        ? null
        : {rows: selHi - selLo + 1, geometry: selectionGeometry(ts, selLo, selHi)}
    );
  }, [selLo, selHi, ts]);

  // A drag from row to row selects them; it ends wherever the button is released.
  const dragRef = useRef<number | null>(null);
  useEffect(() => {
    const end = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointerup', end);
    return () => window.removeEventListener('pointerup', end);
  }, []);

  const cursorInRange = cursorRow >= start && cursorRow < end ? cursorRow : -1;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && sel) {
      // Keep the page's Escape (label deselect) for when nothing is selected here.
      e.stopPropagation();
      setSelection(null);
      return;
    }
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const step = e.key === 'ArrowUp' ? -1 : 1;
    const from = (e.shiftKey ? sel?.focus : undefined) ?? cursorInRange;
    const next = from < 0 ? start : Math.min(end - 1, Math.max(start, from + step));
    if (e.shiftKey) {
      setSelection({
        anchor: sel?.anchor ?? (from < 0 ? next : from),
        focus: next,
        range,
      });
    } else {
      setSelection(null);
    }
    moveCursor(next);
    virtualizer.scrollToIndex(next - start);
  };

  const selectionTint = activeClass?.color ?? 'var(--primary)';

  const first = items[0];
  const last = items[items.length - 1];
  const labelIndex = useMemo(
    () =>
      first && last
        ? labelsCovering(labels, ts[start + first.index], ts[start + last.index])
        : null,
    [labels, ts, start, first, last]
  );

  const minWidth = `${12 + columns.length * 8 + 12}rem`;

  if (count === 0) {
    return (
      <div
        className={cn(
          'flex h-full items-center justify-center text-sm text-muted-foreground',
          className
        )}
      >
        {t('annotate.ts.table.empty')}
      </div>
    );
  }

  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)}>
      {sel && (
        <div className="flex shrink-0 items-center gap-2 border-b bg-muted/40 px-3 py-1 text-xs">
          <span className="truncate tabular-nums" role="status">
            {t('annotate.ts.table.selection', {
              count: selHi - selLo + 1,
              start: formatTime(ts[selLo]),
              end: formatTime(ts[selHi]),
            })}
          </span>
          <div className="flex-1" />
          {onCreateLabel && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1.5 text-xs"
              onClick={() => {
                onCreateLabel(selectionGeometry(ts, selLo, selHi));
                setSelection(null);
              }}
            >
              {activeClass && (
                <span
                  aria-hidden
                  className="size-2 rounded-full"
                  style={{backgroundColor: activeClass.color}}
                />
              )}
              {t('annotate.ts.table.createRange')}
              {activeClass && (
                <span className="text-muted-foreground">{activeClass.name}</span>
              )}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-label={t('annotate.ts.table.clearSelection')}
            onClick={() => setSelection(null)}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
      <div
        ref={scrollRef}
        tabIndex={0}
        role="region"
        aria-label={t('annotate.ts.view.table')}
        className="min-h-0 flex-1 overflow-auto outline-none"
        onKeyDown={onKeyDown}
      >
        <table className="w-full border-collapse text-sm" style={{minWidth}}>
          <thead className="sticky top-0 z-10 bg-background">
            <tr className="flex w-full border-b">
              <th
                scope="col"
                className="sticky left-0 w-48 shrink-0 bg-background px-3 py-2 text-left font-medium"
              >
                {t('annotate.ts.table.time')}
              </th>
              {columns.map(c => (
                <th
                  key={c.name}
                  scope="col"
                  className={cn(
                    'min-w-32 flex-1 truncate px-3 py-2 font-medium',
                    c.values instanceof Float64Array ? 'text-right' : 'text-left'
                  )}
                >
                  {c.color && (
                    <span
                      aria-hidden
                      className="mr-1.5 inline-block size-2 rounded-full align-middle"
                      style={{backgroundColor: c.color}}
                    />
                  )}
                  {c.name}
                  {c.unit && (
                    <span className="ml-1 font-normal text-muted-foreground">
                      ({c.unit})
                    </span>
                  )}
                </th>
              ))}
              <th scope="col" className="w-48 shrink-0 px-3 py-2 text-left font-medium">
                {t('annotate.ts.table.labels')}
              </th>
            </tr>
          </thead>
          <tbody
            className="select-none"
            style={{height: virtualizer.getTotalSize(), position: 'relative'}}
          >
            {items.map(item => {
              const i = start + item.index;
              const ms = ts[i];
              const covering = labelIndex?.at(ms) ?? [];
              const isCursor = i === cursorRow;
              const isSelected = i >= selLo && i <= selHi;
              return (
                <tr
                  key={item.key}
                  aria-current={isCursor || undefined}
                  aria-selected={isSelected || undefined}
                  data-row={i}
                  className={cn(
                    'absolute left-0 flex w-full cursor-default items-center border-b bg-background hover:bg-muted',
                    isCursor && 'bg-accent shadow-[inset_3px_0_0_var(--primary)]'
                  )}
                  style={{
                    top: item.start,
                    height: item.size,
                    ...(isSelected
                      ? {
                          backgroundColor: `color-mix(in oklab, ${selectionTint} 18%, var(--background))`,
                        }
                      : {}),
                  }}
                  onPointerDown={e => {
                    if (e.button !== 0) return;
                    if (e.shiftKey) {
                      const anchor =
                        sel?.anchor ?? (cursorInRange >= 0 ? cursorInRange : i);
                      setSelection({anchor, focus: i, range});
                      return;
                    }
                    dragRef.current = i;
                    setSelection(null);
                    moveCursor(i);
                  }}
                  onPointerEnter={e => {
                    const from = dragRef.current;
                    if (from === null || (e.buttons & 1) === 0) return;
                    setSelection(from === i ? null : {anchor: from, focus: i, range});
                  }}
                >
                  <td className="sticky left-0 w-48 shrink-0 truncate bg-inherit px-3 tabular-nums">
                    <time dateTime={new Date(ms).toISOString()}>{formatTime(ms)}</time>
                  </td>
                  {columns.map(c => {
                    const v = c.values[i];
                    const text = typeof v === 'number' ? formatValue(v) : (v ?? '—');
                    return (
                      <td
                        key={c.name}
                        className={cn(
                          'min-w-32 flex-1 truncate px-3 tabular-nums',
                          typeof v === 'number' ? 'text-right' : 'text-left',
                          text === '—' && 'text-muted-foreground'
                        )}
                      >
                        {text}
                      </td>
                    );
                  })}
                  <td className="flex w-48 shrink-0 items-center gap-1 overflow-hidden px-3">
                    {covering.slice(0, MAX_CHIPS).map(k => {
                      const label = labels[k];
                      const cls = classById.get(label.classId);
                      return (
                        <span
                          key={label.id}
                          data-label-chip={label.classId}
                          className="max-w-24 truncate rounded px-1.5 py-0.5 text-xs text-white"
                          style={{
                            backgroundColor: cls?.color ?? 'var(--muted-foreground)',
                          }}
                        >
                          {cls?.name ?? label.classId}
                        </span>
                      );
                    })}
                    {covering.length > MAX_CHIPS && (
                      <span className="text-xs text-muted-foreground">
                        +{covering.length - MAX_CHIPS}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
