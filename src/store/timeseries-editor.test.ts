import {beforeEach, describe, expect, it, vi} from 'vitest';

import {TS_MIN_SPAN_MS, useTimeSeriesEditor} from '@/store/timeseries-editor';

const store = () => useTimeSeriesEditor.getState();

describe('timeseries editor store', () => {
  beforeEach(() => {
    window.localStorage.clear();
    store().init({bounds: [0, 100_000], labels: []});
  });

  it('starts on the whole span', () => {
    expect(store().range).toEqual([0, 100_000]);
  });

  it('clamps ranges into the bounds and to the minimum span', () => {
    store().setRange(-50_000, 10_000);
    expect(store().range).toEqual([0, 60_000]);
    store().setRange(10, 20);
    expect(store().range![1] - store().range![0]).toBe(TS_MIN_SPAN_MS);
    store().setRange(90_000, 200_000);
    expect(store().range).toEqual([0, 100_000]);
  });

  it('zooms around the cursor', () => {
    store().zoomAt(50_000, 0.5);
    expect(store().range).toEqual([25_000, 75_000]);
    store().panBy(10_000);
    expect(store().range).toEqual([35_000, 85_000]);
    store().resetView();
    expect(store().range).toEqual([0, 100_000]);
  });

  it('edits labels with undo and redo', () => {
    const id = store().addLabel({classId: 'c', geometry: {start_ms: 1, end_ms: 5}});
    expect(store().selectedIds).toEqual([id]);
    expect(store().dirty).toBe(true);
    store().updateLabel(id, {geometry: {start_ms: 2, end_ms: 6}});
    store().undo();
    expect(store().labels[0].geometry.start_ms).toBe(1);
    store().redo();
    expect(store().labels[0].geometry.start_ms).toBe(2);
    store().removeLabels([id]);
    expect(store().labels).toEqual([]);
    expect(store().selectedIds).toEqual([]);
    store().markSaved();
    expect(store().dirty).toBe(false);
  });

  it('keeps locked labels', () => {
    store().loadLabels([
      {
        id: 'a',
        classId: 'c',
        geometry: {start_ms: 0, end_ms: 1},
        isLocked: true,
        isHidden: false,
      },
    ]);
    store().updateLabel('a', {classId: 'd'});
    store().removeLabels(['a']);
    expect(store().labels[0].classId).toBe('c');
  });

  it('selects with modifiers', () => {
    store().select(['a', 'b']);
    store().select(['b', 'c'], 'toggle');
    expect(store().selectedIds.sort()).toEqual(['a', 'c']);
    store().select(['d'], 'add');
    expect(store().selectedIds).toContain('d');
  });

  it('persists view preferences', () => {
    store().setViewMode('stack');
    store().setNormalize(false);
    expect(window.localStorage.getItem('cvp.annotate.ts.viewMode')).toBe('"stack"');
    expect(window.localStorage.getItem('cvp.annotate.ts.normalize')).toBe('false');
  });

  it('restores the table view and drops unknown view modes', async () => {
    window.localStorage.setItem('cvp.annotate.ts.viewMode', '"table"');
    vi.resetModules();
    let fresh = await import('@/store/timeseries-editor');
    expect(fresh.useTimeSeriesEditor.getState().viewMode).toBe('table');
    window.localStorage.setItem('cvp.annotate.ts.viewMode', '"grid"');
    vi.resetModules();
    fresh = await import('@/store/timeseries-editor');
    expect(fresh.useTimeSeriesEditor.getState().viewMode).toBe('overlay');
  });

  it('toggles channels', () => {
    store().toggleChannel('temp');
    expect(store().hidden.temp).toBe(true);
    store().toggleChannel('temp');
    expect(store().hidden.temp).toBeFalsy();
  });
});
