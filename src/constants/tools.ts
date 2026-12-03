import {
  BetweenHorizontalStart,
  Flag,
  MousePointer2,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';

import type {TsTool} from '@/store/timeseries-editor';

/**
 * 시계열 편집기의 도구 막대. 막대는 이 순서로 그리고, 글자 단축키는 `toolForShortcut` 이 고른다. 2D · 3D
 * 편집기의 도구 표(그 편집기의 `constants/tools.ts`)와 따로 둔다(docs/guides/editor-boundary.md).
 */
export interface TsToolDef {
  tool: TsTool;
  icon: LucideIcon;
  /** i18n key under `annotate.tools.*`. */
  labelKey: string;
  shortcut: string;
}

export const TS_TOOL_DEFS: readonly TsToolDef[] = [
  {
    tool: 'select',
    icon: MousePointer2,
    labelKey: 'annotate.tools.select',
    shortcut: 'V',
  },
  {
    tool: 'range',
    icon: BetweenHorizontalStart,
    labelKey: 'annotate.tools.range',
    shortcut: 'R',
  },
  {tool: 'event', icon: Flag, labelKey: 'annotate.tools.event', shortcut: 'E'},
  {tool: 'time-zoom', icon: ZoomIn, labelKey: 'annotate.tools.timeZoom', shortcut: 'Z'},
];

/** The tool a plain letter key selects, if any. */
export function toolForShortcut(key: string): TsTool | undefined {
  const upper = key.toUpperCase();
  return TS_TOOL_DEFS.find(def => def.shortcut === upper)?.tool;
}
