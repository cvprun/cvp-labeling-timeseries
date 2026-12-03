import {Check} from 'lucide-react';

import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';
import type {TimeSeriesChannel} from '@/types/timeseries';

export interface TimeSeriesChannelPanelProps {
  channels?: readonly TimeSeriesChannel[];
  colors?: Record<string, string>;
  hidden?: Record<string, boolean>;
  /** Formatted value of each channel at the cursor. */
  cursorValues?: Record<string, string>;
  /** Sample facts shown under the list (already formatted). */
  facts?: Array<{label: string; value: string}>;
  onToggle?: (name: string) => void;
  className?: string;
}

/** Channel list of the time-series editor: visibility, color, value at the cursor. */
export default function TimeSeriesChannelPanel({
  channels = [],
  colors = {},
  hidden = {},
  cursorValues = {},
  facts = [],
  onToggle,
  className,
}: TimeSeriesChannelPanelProps) {
  const {t} = useEditorI18n();
  return (
    <div className={cn('flex min-h-0 flex-col gap-1 overflow-y-auto p-2', className)}>
      <h2 className="px-2 pb-1 pt-1 text-xs font-semibold text-muted-foreground">
        {t('annotate.ts.channels')}
      </h2>
      <ul className="space-y-0.5">
        {channels.map(channel => {
          const shown = !hidden[channel.name];
          const color = colors[channel.name] ?? 'currentColor';
          return (
            <li key={channel.name}>
              <button
                type="button"
                role="checkbox"
                aria-checked={shown}
                onClick={() => onToggle?.(channel.name)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-accent',
                  !shown && 'text-muted-foreground'
                )}
              >
                <span
                  aria-hidden="true"
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border"
                  style={shown ? {background: color, borderColor: color} : undefined}
                >
                  {shown && (
                    <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-mono text-xs">{channel.name}</span>
                  <span className="truncate text-[11px] text-muted-foreground">
                    {[
                      channel.unit,
                      channel.role !== 'target'
                        ? t(`annotate.ts.role.${channel.role}`)
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <span className="font-mono text-xs tabular-nums">
                  {cursorValues[channel.name] ?? ''}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {facts.length > 0 && (
        <dl className="mx-2 mt-3 space-y-1 border-t pt-3 text-xs">
          {facts.map(fact => (
            <div key={fact.label} className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{fact.label}</dt>
              <dd className="text-right font-medium tabular-nums">{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
