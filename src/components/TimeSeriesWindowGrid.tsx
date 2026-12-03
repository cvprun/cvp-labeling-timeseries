import {ChevronLeft, ChevronRight} from 'lucide-react';

import TimeSeriesMiniChart from '@/components/TimeSeriesMiniChart';
import {Button} from '@/ui/button';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';

export interface GridWindow {
  start_ms: number;
  end_ms: number;
  /** Class of the window label, or null when unlabeled. */
  classId: string | null;
  /** Probability of an agent prediction, when there is one. */
  prob?: number;
}

export interface GridClass {
  id: string;
  name: string;
  color: string;
}

export interface GridChannel {
  name: string;
  color: string;
  values: Float64Array;
}

export interface TimeSeriesWindowGridProps {
  ts: Float64Array;
  /** Channels drawn on each card (the first two read best). */
  channels?: readonly GridChannel[];
  /** Windows to show, already filtered, with their index in the full list. */
  windows?: ReadonlyArray<GridWindow & {index: number}>;
  classes?: readonly GridClass[];
  selectedIndex?: number | null;
  page?: number;
  pageSize?: number;
  formatWindow?: (start: number, end: number) => string;
  onSelect?: (index: number) => void;
  onPageChange?: (page: number) => void;
}

/**
 * Cards of fixed windows (C): a sparkline, the time span and the class chip.
 * Picking a card selects the window; classes are assigned from the detail
 * panel. Pages of `pageSize` keep the DOM small on long series.
 */
export default function TimeSeriesWindowGrid({
  ts,
  channels = [],
  windows = [],
  classes = [],
  selectedIndex = null,
  page = 0,
  pageSize = 40,
  formatWindow = (a, b) => `${a}–${b}`,
  onSelect,
  onPageChange,
}: TimeSeriesWindowGridProps) {
  const {t} = useEditorI18n();
  const pages = Math.max(1, Math.ceil(windows.length / pageSize));
  const current = Math.min(page, pages - 1);
  const shown = windows.slice(current * pageSize, (current + 1) * pageSize);
  const classOf = new Map(classes.map(c => [c.id, c]));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {shown.length === 0 ? (
        <p className="m-auto text-sm text-muted-foreground">
          {t('annotate.ts.windows.empty')}
        </p>
      ) : (
        <ul
          aria-label={t('annotate.ts.windows.title')}
          className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3 overflow-y-auto p-0.5"
        >
          {shown.map(w => {
            const cls = w.classId ? classOf.get(w.classId) : undefined;
            const selected = w.index === selectedIndex;
            return (
              <li key={w.index}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect?.(w.index)}
                  className={cn(
                    'flex w-full flex-col gap-1.5 rounded-lg border bg-card p-2 text-left transition-shadow',
                    selected
                      ? 'border-foreground ring-2 ring-foreground/10'
                      : 'hover:border-foreground/40'
                  )}
                >
                  <span className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-mono text-muted-foreground">
                      {formatWindow(w.start_ms, w.end_ms)}
                    </span>
                    <span className="flex shrink-0 items-center gap-1 font-medium">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-sm"
                        style={{background: cls?.color ?? 'var(--muted-foreground)'}}
                      />
                      <span className={cls ? '' : 'text-muted-foreground'}>
                        {cls?.name ?? t('annotate.ts.windows.unlabeled')}
                      </span>
                    </span>
                  </span>
                  <span
                    className="block rounded"
                    style={{background: cls ? `${cls.color}14` : undefined}}
                  >
                    <TimeSeriesMiniChart
                      series={channels
                        .slice(0, 2)
                        .map(c => ({ts, values: c.values, color: c.color}))}
                      from={w.start_ms}
                      to={w.end_ms}
                      height={52}
                    />
                  </span>
                  {w.prob !== undefined && (
                    <span className="text-[10px] tabular-nums text-muted-foreground">
                      {t('annotate.ts.windows.prob', {prob: Math.round(w.prob * 100)})}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 && (
        <nav
          className="flex items-center justify-center gap-2"
          aria-label={t('annotate.ts.windows.pages')}
        >
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            aria-label={t('annotate.ts.windows.prevPage')}
            disabled={current === 0}
            onClick={() => onPageChange?.(current - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs tabular-nums text-muted-foreground">
            {current + 1} / {pages}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            aria-label={t('annotate.ts.windows.nextPage')}
            disabled={current >= pages - 1}
            onClick={() => onPageChange?.(current + 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </nav>
      )}
    </div>
  );
}
