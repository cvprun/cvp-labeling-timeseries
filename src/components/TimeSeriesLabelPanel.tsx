import {Trash2} from 'lucide-react';

import {Button} from '@/ui/button';
import {Checkbox} from '@/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {
  LABEL_LIST_FILTERS,
  matchesLabelFilter,
  type LabelListFilter,
} from '@/lib/labels';
import {cn} from '@/ui/cn';
import type {TsLabel} from '@/store/timeseries-editor';

export interface LabelPanelClass {
  id: string;
  name: string;
  color: string;
  hotkey?: string | null;
}

export interface TimeSeriesLabelPanelProps {
  classes?: readonly LabelPanelClass[];
  labels?: readonly TsLabel[];
  activeClassId?: string | null;
  /** The single selected label, if exactly one is selected. */
  selected?: TsLabel | null;
  selectedCount?: number;
  /** Numeric channels a label can be limited to. */
  channels?: readonly string[];
  /** Formats a time for display (user time zone). */
  formatTime?: (ms: number) => string;
  formatSpan?: (ms: number) => string;
  /** Opens class management when the dataset has none. */
  onOpenClasses?: () => void;
  /** Label list filter (the list is hidden when there are no labels). */
  listFilter?: LabelListFilter;
  selectedIds?: readonly string[];
  onListFilterChange?: (filter: LabelListFilter) => void;
  onFocusLabel?: (id: string) => void;
  onActiveClassChange?: (classId: string) => void;
  onClassChange?: (classId: string) => void;
  onChannelsChange?: (channels: string[] | undefined) => void;
  onDelete?: () => void;
  className?: string;
}

/**
 * Right panel of the time-series editor: the class to draw with, the selected
 * label (class, span, channel scope) and the label list.
 */
export default function TimeSeriesLabelPanel({
  classes = [],
  labels = [],
  activeClassId,
  selected,
  selectedCount = 0,
  channels = [],
  formatTime = ms => String(ms),
  formatSpan = ms => `${ms} ms`,
  onOpenClasses,
  listFilter = 'all',
  selectedIds = [],
  onListFilterChange,
  onFocusLabel,
  onActiveClassChange,
  onClassChange,
  onChannelsChange,
  onDelete,
  className,
}: TimeSeriesLabelPanelProps) {
  const {t} = useEditorI18n();
  const counts = new Map<string, number>();
  for (const l of labels) counts.set(l.classId, (counts.get(l.classId) ?? 0) + 1);

  const scoped = selected?.geometry.channels;
  const toggleChannel = (name: string, on: boolean) => {
    const current = new Set(scoped ?? channels);
    if (on) current.add(name);
    else current.delete(name);
    const next = channels.filter(c => current.has(c));
    // Every channel ticked is the same as no limit.
    onChannelsChange?.(
      next.length === channels.length || next.length === 0 ? undefined : next
    );
  };

  return (
    <div className={cn('flex min-h-0 flex-col gap-4 overflow-y-auto p-3', className)}>
      <section>
        <h2 className="mb-1.5 text-xs font-semibold text-muted-foreground">
          {t('annotate.ts.classes')}
        </h2>
        {classes.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {t('annotate.ts.noClasses')}{' '}
            {onOpenClasses && (
              <button
                type="button"
                className="underline underline-offset-2 hover:text-foreground"
                onClick={onOpenClasses}
              >
                {t('annotate.ts.createClasses')}
              </button>
            )}
          </p>
        ) : (
          <div
            role="radiogroup"
            aria-label={t('annotate.ts.classes')}
            className="space-y-0.5"
          >
            {classes.map(c => {
              const active = c.id === activeClassId;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onActiveClassChange?.(c.id)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-sm',
                    active
                      ? 'border-foreground bg-accent'
                      : 'border-transparent hover:bg-accent'
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{background: c.color}}
                  />
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {counts.get(c.id) ?? 0}
                  </span>
                  {c.hotkey && (
                    <kbd className="rounded border px-1 font-mono text-[11px] text-muted-foreground">
                      {c.hotkey}
                    </kbd>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {selected ? (
        <section
          className="space-y-2 border-t pt-3"
          aria-label={t('annotate.ts.selection')}
        >
          <h2 className="text-xs font-semibold text-muted-foreground">
            {t('annotate.ts.selection')}
          </h2>
          <Select
            value={selected.classId}
            onValueChange={v => onClassChange?.(v)}
            disabled={selected.isLocked}
          >
            <SelectTrigger className="h-8" aria-label={t('annotate.ts.labelClass')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {classes.map(c => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <dl className="space-y-1 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{t('annotate.ts.start')}</dt>
              <dd className="font-mono">{formatTime(selected.geometry.start_ms)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{t('annotate.ts.end')}</dt>
              <dd className="font-mono">{formatTime(selected.geometry.end_ms)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{t('annotate.ts.duration')}</dt>
              <dd>
                {selected.geometry.start_ms === selected.geometry.end_ms
                  ? t('annotate.ts.event')
                  : formatSpan(selected.geometry.end_ms - selected.geometry.start_ms)}
              </dd>
            </div>
          </dl>
          {channels.length > 1 && (
            <fieldset className="space-y-1" disabled={selected.isLocked}>
              <legend className="mb-1 text-xs text-muted-foreground">
                {t('annotate.ts.appliesTo')}
              </legend>
              {channels.map(name => {
                const id = `ts-scope-${name}`;
                return (
                  <label
                    key={name}
                    htmlFor={id}
                    className="flex items-center gap-2 text-xs"
                  >
                    <Checkbox
                      id={id}
                      checked={!scoped || scoped.includes(name)}
                      onCheckedChange={v => toggleChannel(name, v === true)}
                    />
                    <span className="font-mono">{name}</span>
                  </label>
                );
              })}
            </fieldset>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-8 w-full gap-1.5"
            onClick={onDelete}
            disabled={selected.isLocked}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t('annotate.ts.deleteLabel')}
          </Button>
        </section>
      ) : selectedCount > 1 ? (
        <section className="space-y-2 border-t pt-3">
          <p className="text-xs text-muted-foreground">
            {t('annotate.ts.multiSelected', {count: selectedCount})}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="h-8 w-full gap-1.5"
            onClick={onDelete}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {t('annotate.ts.deleteLabels')}
          </Button>
        </section>
      ) : null}

      {labels.length > 0 && (
        <section
          className="space-y-2 border-t pt-3"
          aria-label={t('annotate.ts.labels')}
        >
          <h2 className="text-xs font-semibold text-muted-foreground">
            {t('annotate.ts.labels')}{' '}
            <span className="tabular-nums">{labels.length}</span>
          </h2>
          <div
            role="radiogroup"
            aria-label={t('annotate.ts.labels')}
            className="flex flex-wrap gap-1"
          >
            {LABEL_LIST_FILTERS.map(f => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={listFilter === f}
                onClick={() => onListFilterChange?.(f)}
                className={cn(
                  'h-6 rounded-full border px-2.5 text-[11px]',
                  listFilter === f
                    ? 'border-foreground bg-foreground text-background'
                    : 'hover:bg-accent'
                )}
              >
                {t(`annotate.ts.filter.${f}`)}{' '}
                <span className="tabular-nums opacity-70">
                  {labels.filter(l => matchesLabelFilter(l, f)).length}
                </span>
              </button>
            ))}
          </div>
          <ul className="space-y-1">
            {[...labels]
              .filter(l => matchesLabelFilter(l, listFilter))
              .sort((a, b) => a.geometry.start_ms - b.geometry.start_ms)
              .map(l => {
                const cls = classes.find(c => c.id === l.classId);
                const isEvent = l.geometry.start_ms === l.geometry.end_ms;
                return (
                  <li key={l.id}>
                    <button
                      type="button"
                      aria-pressed={selectedIds.includes(l.id)}
                      onClick={() => onFocusLabel?.(l.id)}
                      className={cn(
                        'grid w-full grid-cols-[10px_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 rounded-md border px-2 py-1.5 text-left',
                        selectedIds.includes(l.id)
                          ? 'border-foreground bg-accent'
                          : 'hover:bg-accent'
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{background: cls?.color ?? '#888'}}
                      />
                      <span className="truncate text-xs font-medium">
                        {cls?.name ?? '—'}
                      </span>
                      <span className="max-w-24 truncate rounded-full border px-1.5 text-[10px] text-muted-foreground">
                        {l.geometry.channels?.join(', ') ?? t('annotate.ts.scopeAll')}
                      </span>
                      <span />
                      <span className="col-span-2 truncate font-mono text-[11px] text-muted-foreground">
                        {isEvent
                          ? formatTime(l.geometry.start_ms)
                          : `${formatTime(l.geometry.start_ms)} – ${formatTime(l.geometry.end_ms)}`}
                      </span>
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      )}
    </div>
  );
}
