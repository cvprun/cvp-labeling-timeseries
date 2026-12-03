import TimeSeriesMiniChart from '@/components/TimeSeriesMiniChart';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {lowerBound, upperBound} from '@/lib/downsample';
import {cn} from '@/ui/cn';

import type {
  GridChannel,
  GridClass,
  GridWindow,
} from '@/components/TimeSeriesWindowGrid';

export interface TimeSeriesWindowDetailProps {
  ts: Float64Array;
  channels?: readonly GridChannel[];
  window?: GridWindow | null;
  /** "12 / 28" */
  position?: string;
  title?: string;
  classes?: ReadonlyArray<GridClass & {hotkey?: string | null}>;
  onAssign?: (classId: string | null) => void;
}

function stats(ts: Float64Array, values: Float64Array, from: number, to: number) {
  const a = lowerBound(ts, from);
  const b = upperBound(ts, to);
  let sum = 0;
  let n = 0;
  let max = -Infinity;
  for (let i = a; i < b; i++) {
    const v = values[i];
    if (Number.isNaN(v)) continue;
    sum += v;
    n++;
    if (v > max) max = v;
  }
  return n ? {mean: sum / n, max} : null;
}

const fmt = (v: number) => Number(v.toPrecision(4)).toString();

/** Right panel of the window mode: the selected window up close and the class buttons. */
export default function TimeSeriesWindowDetail({
  ts,
  channels = [],
  window: w,
  position,
  title,
  classes = [],
  onAssign,
}: TimeSeriesWindowDetailProps) {
  const {t} = useEditorI18n();
  if (!w) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        {t('annotate.ts.windows.pick')}
      </p>
    );
  }
  return (
    <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="truncate text-sm font-semibold">{title}</h2>
        {position && (
          <span className="shrink-0 text-xs text-muted-foreground">{position}</span>
        )}
      </div>
      <div className="rounded-md bg-muted/50 p-1">
        <TimeSeriesMiniChart
          series={channels
            .slice(0, 4)
            .map(c => ({ts, values: c.values, color: c.color}))}
          from={w.start_ms}
          to={w.end_ms}
          height={180}
          ariaLabel={title}
        />
      </div>
      <dl className="grid grid-cols-2 gap-2">
        {channels.slice(0, 4).map(c => {
          const s = stats(ts, c.values, w.start_ms, w.end_ms);
          return (
            <div key={c.name} className="rounded-md border p-2">
              <dt className="truncate font-mono text-[11px] text-muted-foreground">
                {c.name}
              </dt>
              <dd className="text-sm font-semibold tabular-nums">
                {s
                  ? `${fmt(s.mean)} · ${t('annotate.ts.windows.max')} ${fmt(s.max)}`
                  : '—'}
              </dd>
            </div>
          );
        })}
      </dl>
      <div
        role="radiogroup"
        aria-label={t('annotate.ts.classes')}
        className="space-y-1.5"
      >
        {classes.map(c => {
          const checked = w.classId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => onAssign?.(checked ? null : c.id)}
              className={cn(
                'flex h-10 w-full items-center gap-2.5 rounded-md border px-3 text-sm',
                checked ? 'font-medium' : 'hover:bg-accent'
              )}
              style={
                checked ? {borderColor: c.color, background: `${c.color}14`} : undefined
              }
            >
              <span
                aria-hidden="true"
                className="h-3 w-3 rounded-sm"
                style={{background: c.color}}
              />
              <span className="flex-1 text-left">{c.name}</span>
              {c.hotkey && (
                <kbd className="rounded border px-1.5 font-mono text-[11px] text-muted-foreground">
                  {c.hotkey}
                </kbd>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {t('annotate.ts.windows.hint')}
      </p>
    </div>
  );
}
