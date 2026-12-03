import type {ReactNode} from 'react';

import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';

import Hint from '@/ui/Hint';
import TimeSeriesViewModeToggle from '@/components/TimeSeriesViewModeToggle';
import {Button} from '@/ui/button';
import {Switch} from '@/ui/switch';
import {TS_TOOL_DEFS} from '@/constants/tools';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';
import type {TsTool} from '@/store/timeseries-editor';
import type {TimeSeriesViewMode} from '@/types/timeseries';

export type TsSaveState =
  'clean' | 'dirty' | 'saving' | 'saved' | 'failed' | 'conflict';

export interface TimeSeriesToolbarProps {
  tool?: TsTool;
  viewMode?: TimeSeriesViewMode;
  normalize?: boolean;
  /** Visible range, already formatted. */
  rangeLabel?: string;
  saveState?: TsSaveState;
  canUndo?: boolean;
  canRedo?: boolean;
  position?: string;
  hasPrevious?: boolean;
  hasNext?: boolean;
  /** Extra controls between the view controls and the range (e.g. mode switch). */
  children?: ReactNode;
  onToolChange?: (tool: TsTool) => void;
  onViewModeChange?: (mode: TimeSeriesViewMode) => void;
  onNormalizeChange?: (on: boolean) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onSave?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  /** Table view: downloads the visible range as CSV (the button shows only when set). */
  onDownloadCsv?: () => void;
  /** Why the CSV download is unavailable (e.g. too many rows); disables the button. */
  csvDisabledReason?: string;
}

const SAVE_LABEL = {
  clean: null,
  dirty: 'annotate.unsavedChanges',
  saving: 'annotate.saving',
  saved: 'annotate.saved',
  failed: 'annotate.saveFailed',
  conflict: 'annotate.conflict.message',
} as const satisfies Record<TsSaveState, string | null>;

/** First row of the time-series editor: tools, view, range, save, sample navigation. */
export default function TimeSeriesToolbar({
  tool = 'select',
  viewMode = 'overlay',
  normalize = true,
  rangeLabel,
  saveState = 'clean',
  canUndo = false,
  canRedo = false,
  position,
  hasPrevious = false,
  hasNext = false,
  children,
  onToolChange,
  onViewModeChange,
  onNormalizeChange,
  onUndo,
  onRedo,
  onSave,
  onPrevious,
  onNext,
  onDownloadCsv,
  csvDisabledReason,
}: TimeSeriesToolbarProps) {
  const {t} = useEditorI18n();
  const saveLabel = SAVE_LABEL[saveState];
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-2 border-b px-3 py-1.5">
      <div
        role="radiogroup"
        aria-label={t('annotate.ts.tools')}
        className="flex gap-0.5 rounded-md bg-muted p-0.5"
      >
        {TS_TOOL_DEFS.map(def => {
          const id = def.tool;
          const Icon = def.icon;
          const label = `${t(def.labelKey as 'annotate.tools.range')} (${def.shortcut})`;
          const checked = tool === id;
          // The table selects rows instead of drawing on a chart.
          const disabled = viewMode === 'table' && id !== 'select';
          return (
            <Hint key={id} label={label}>
              <button
                type="button"
                role="radio"
                aria-checked={checked}
                aria-label={label}
                disabled={disabled}
                onClick={() => onToolChange?.(id)}
                className={cn(
                  'flex h-7 w-8 items-center justify-center rounded disabled:opacity-40',
                  checked
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </button>
            </Hint>
          );
        })}
      </div>
      <TimeSeriesViewModeToggle value={viewMode} onChange={onViewModeChange} />
      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Switch
          checked={normalize}
          onCheckedChange={onNormalizeChange}
          disabled={viewMode !== 'overlay'}
          aria-label={t('annotate.ts.normalize')}
        />
        <span className="hidden md:inline">{t('annotate.ts.normalize')}</span>
      </label>
      {onDownloadCsv && (
        <Hint label={csvDisabledReason ?? t('annotate.ts.table.csvHint')}>
          {/* A span keeps the hint reachable while the button is disabled. */}
          <span>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-xs"
              disabled={csvDisabledReason !== undefined}
              onClick={onDownloadCsv}
            >
              <Download className="h-3.5 w-3.5" />
              {t('annotate.ts.table.csv')}
            </Button>
          </span>
        </Hint>
      )}
      {children}
      <div className="flex-1" />
      {rangeLabel && (
        <span className="hidden font-mono text-xs text-muted-foreground xl:inline">
          {rangeLabel}
        </span>
      )}
      {saveLabel && (
        <span
          role="status"
          className={cn(
            'flex items-center gap-1 text-xs',
            saveState === 'failed' || saveState === 'conflict'
              ? 'text-destructive'
              : 'text-muted-foreground'
          )}
        >
          {saveState === 'saving' && <Loader2 className="h-3 w-3 animate-spin" />}
          {t(saveLabel)}
        </span>
      )}
      <div className="flex items-center gap-0.5">
        <Hint label={t('annotate.undo')}>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label={t('annotate.undo')}
            disabled={!canUndo}
            onClick={onUndo}
          >
            <Undo2 className="h-4 w-4" />
          </Button>
        </Hint>
        <Hint label={t('annotate.redo')}>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label={t('annotate.redo')}
            disabled={!canRedo}
            onClick={onRedo}
          >
            <Redo2 className="h-4 w-4" />
          </Button>
        </Hint>
        <Button
          size="sm"
          variant={saveState === 'dirty' ? 'default' : 'outline'}
          className="h-8 gap-1.5"
          disabled={
            saveState === 'saving' || saveState === 'clean' || saveState === 'saved'
          }
          onClick={onSave}
        >
          <Save className="h-3.5 w-3.5" />
          {t('annotate.save')}
        </Button>
      </div>
      <div className="flex items-center gap-1">
        <Hint label={t('annotate.help.prevSample')}>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            aria-label={t('annotate.help.prevSample')}
            disabled={!hasPrevious}
            onClick={onPrevious}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
        </Hint>
        {position && (
          <span className="min-w-12 text-center text-xs tabular-nums text-muted-foreground">
            {position}
          </span>
        )}
        <Hint label={t('annotate.help.nextSample')}>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            aria-label={t('annotate.help.nextSample')}
            disabled={!hasNext}
            onClick={onNext}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </Hint>
      </div>
    </div>
  );
}
