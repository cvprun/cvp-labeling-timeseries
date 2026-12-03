import {describe, expect, it} from 'vitest';

import type {AnnotationRow} from '@/types/annotation';

import {labelsFromAnnotations} from '@/lib/labels';

describe('labelsFromAnnotations', () => {
  it('keeps only valid time_range rows', () => {
    const rows = [
      {
        id: 'a',
        class_id: 'c',
        geometry_type: 'time_range',
        geometry: {start_ms: 1, end_ms: 2},
        is_locked: true,
        is_hidden: false,
      },
      {
        id: 'b',
        class_id: 'c',
        geometry_type: 'rectangle',
        geometry: {x: 1},
        is_locked: false,
        is_hidden: false,
      },
      {
        id: 'c',
        class_id: 'c',
        geometry_type: 'time_range',
        geometry: {start_ms: 5, end_ms: 2},
        is_locked: false,
        is_hidden: false,
      },
    ] as unknown as AnnotationRow[];
    expect(labelsFromAnnotations(rows)).toEqual([
      {
        id: 'a',
        classId: 'c',
        geometry: {start_ms: 1, end_ms: 2},
        isLocked: true,
        isHidden: false,
      },
    ]);
  });
});
