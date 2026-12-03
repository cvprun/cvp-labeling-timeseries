import {Layers, Rows3, Table2} from 'lucide-react';

import Hint from '@/ui/Hint';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';
import type {TimeSeriesViewMode} from '@/types/timeseries';

export interface TimeSeriesViewModeToggleProps {
  value?: TimeSeriesViewMode;
  disabled?: boolean;
  onChange?: (mode: TimeSeriesViewMode) => void;
}

const MODES = [
  {mode: 'overlay', icon: Layers},
  {mode: 'stack', icon: Rows3},
  {mode: 'table', icon: Table2},
] as const;

/** Overlaid channels (one chart), stacked channels (one row each) or a table of rows. */
export default function TimeSeriesViewModeToggle({
  value = 'overlay',
  disabled = false,
  onChange,
}: TimeSeriesViewModeToggleProps) {
  const {t} = useEditorI18n();
  return (
    <div
      role="radiogroup"
      aria-label={t('annotate.ts.viewMode')}
      className="flex gap-0.5 rounded-md bg-muted p-0.5"
    >
      {MODES.map(({mode, icon: Icon}) => {
        const label = t(`annotate.ts.view.${mode}`);
        const checked = value === mode;
        return (
          <Hint key={mode} label={t(`annotate.ts.view.${mode}Hint`)}>
            <button
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={label}
              disabled={disabled}
              onClick={() => onChange?.(mode)}
              className={cn(
                'flex h-7 items-center gap-1.5 rounded px-2 text-xs',
                checked
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">{label}</span>
            </button>
          </Hint>
        );
      })}
    </div>
  );
}
