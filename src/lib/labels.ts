/**
 * Converting between `annotations` rows and the time-series editor's labels.
 */
import type {TsLabel} from '@/store/timeseries-editor';
import type {AnnotationRow} from '@/types/annotation';
import type {TimeRangeGeometry} from '@/types/timeseries';

import {isTimeRangeGeometry} from '@/lib/geometry';

/** Server rows → editable labels (other geometries are left alone). */
export function labelsFromAnnotations(rows: readonly AnnotationRow[]): TsLabel[] {
  return rows
    .filter(
      row => row.geometry_type === 'time_range' && isTimeRangeGeometry(row.geometry)
    )
    .map(row => ({
      id: row.id,
      classId: row.class_id,
      geometry: row.geometry as unknown as TimeRangeGeometry,
      isLocked: row.is_locked,
      isHidden: row.is_hidden,
    }));
}

export type LabelListFilter = 'all' | 'global' | 'channel' | 'event';

export const LABEL_LIST_FILTERS: readonly LabelListFilter[] = [
  'all',
  'global',
  'channel',
  'event',
];

/** Whether a label passes a list filter. */
export function matchesLabelFilter(label: TsLabel, filter: LabelListFilter): boolean {
  const isEvent = label.geometry.start_ms === label.geometry.end_ms;
  if (filter === 'event') return isEvent;
  if (filter === 'global') return !isEvent && !label.geometry.channels;
  if (filter === 'channel') return !isEvent && !!label.geometry.channels;
  return true;
}
