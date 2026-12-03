import {describe, expect, it} from 'vitest';

import {
  addClass,
  addSeries,
  applyCvp,
  clearAll,
  deleteClass,
  markExported,
  openSample,
  replaceAnnotations,
  updateClass,
} from '~/host/actions';
import {createStore, EMPTY_STATE, type DemoState} from '~/host/store';
import type {IntakeSeries} from '~/intake/timeseries';

function series(name: string): IntakeSeries {
  return {
    name,
    file: `${name}.csv`,
    columns: {ts: Float64Array.from([0, 1]), channels: {v: Float64Array.from([1, 2])}},
    meta: {
      version: 1,
      series_id: name,
      timezone: 'UTC',
      start_ms: 0,
      end_ms: 1,
      rows: 2,
      interval_ms: 1,
      regular: true,
      channels: [{name: 'v', role: 'target', dtype: 'f64'}],
    },
  };
}

function setup() {
  const store = createStore<DemoState>(EMPTY_STATE);
  addSeries(store, [series('a.parquet'), series('b.parquet')]);
  return store;
}

const RANGE = {
  classId: 'c',
  geometryType: 'time_range',
  geometry: {start_ms: 0, end_ms: 1},
};

describe('addSeries', () => {
  it('adds samples in order and opens the first one', () => {
    const store = setup();
    const {samples, openSampleId, columns} = store.getState();
    expect(samples.map(s => s.name)).toEqual(['a.parquet', 'b.parquet']);
    expect(samples[0]).toMatchObject({dataset_id: 'local', status: 'unlabeled'});
    expect(samples[0].metadata.ts).toMatchObject({rows: 2});
    expect(openSampleId).toBe(samples[0].id);
    expect(columns[samples[1].id].ts).toHaveLength(2);
  });

  it('skips names already open', () => {
    const store = setup();
    expect(addSeries(store, [series('A.parquet'), series('c.parquet')])).toEqual({
      added: 1,
      duplicates: ['A.parquet'],
    });
    expect(store.getState().samples).toHaveLength(3);
  });

  it('keeps the open sample when more arrive', () => {
    const store = setup();
    const second = store.getState().samples[1].id;
    openSample(store, second);
    addSeries(store, [series('c.parquet')]);
    expect(store.getState().openSampleId).toBe(second);
  });
});

describe('replaceAnnotations', () => {
  it('replaces the rows, moves updated_at forward and marks the work unexported', () => {
    const store = setup();
    const [a, b] = store.getState().samples;
    const rows = replaceAnnotations(store, a.id, [RANGE, {...RANGE, isHidden: true}]);
    const state = store.getState();
    expect(state.annotations[a.id]).toBe(rows);
    expect(rows.map(r => [r.class_id, r.is_hidden, r.track_id])).toEqual([
      ['c', false, null],
      ['c', true, null],
    ]);
    expect(state.samples[0].updated_at > a.updated_at).toBe(true);
    expect(state.samples[1]).toBe(b);
    expect(state.dirtySinceExport).toBe(true);

    replaceAnnotations(store, a.id, []);
    expect(store.getState().annotations[a.id]).toEqual([]);
  });

  it('rejects an unknown sample', () => {
    expect(() => replaceAnnotations(setup(), 'nope', [])).toThrow();
  });

  it('is cleared by an export', () => {
    const store = setup();
    replaceAnnotations(store, store.getState().samples[0].id, [RANGE]);
    markExported(store);
    expect(store.getState().dirtySinceExport).toBe(false);
  });
});

describe('classes', () => {
  it('adds with the next hotkey and refuses empty or taken names', () => {
    const store = setup();
    const first = addClass(store, {name: ' anomaly ', color: '#ff0000'});
    expect(first).toMatchObject({
      name: 'anomaly',
      geometry_type: 'time_range',
      hotkey: '1',
    });
    expect(addClass(store, {name: 'Anomaly', color: '#000000'})).toBe('duplicateName');
    expect(addClass(store, {name: '  ', color: '#000000'})).toBe('emptyName');
    expect(addClass(store, {name: 'downtime', color: '#000000'})).toMatchObject({
      hotkey: '2',
    });
  });

  it('renames and recolors', () => {
    const store = setup();
    const cls = addClass(store, {name: 'a', color: '#ff0000'});
    if (typeof cls === 'string') throw new Error(cls);
    expect(updateClass(store, cls.id, {name: 'b', color: '#00ff00'})).toBeNull();
    expect(store.getState().classes[0]).toMatchObject({name: 'b', color: '#00ff00'});
  });

  it('does not delete a class that labels use', () => {
    const store = setup();
    const cls = addClass(store, {name: 'a', color: '#ff0000'});
    if (typeof cls === 'string') throw new Error(cls);
    const sample = store.getState().samples[0].id;
    replaceAnnotations(store, sample, [{...RANGE, classId: cls.id}]);
    expect(deleteClass(store, cls.id)).toBe('inUse');
    replaceAnnotations(store, sample, []);
    expect(deleteClass(store, cls.id)).toBeNull();
    expect(store.getState().classes).toEqual([]);
  });
});

describe('applyCvp', () => {
  it('fills samples by name, makes missing classes and counts the rest', () => {
    const store = setup();
    addClass(store, {name: 'anomaly', color: '#ff0000'});
    const before = store.getState().loadRevision;
    const result = applyCvp(store, {
      samples: [
        {
          name: 'a.parquet',
          items: [
            {
              class_name: 'anomaly',
              geometry_type: 'time_range',
              geometry: {start_ms: 0, end_ms: 1},
              frame_index: null,
              track_id: null,
              is_locked: true,
              is_hidden: false,
            },
            {
              class_name: 'spike',
              geometry_type: 'time_range',
              geometry: {start_ms: 1, end_ms: 1, kind: 'event'},
              frame_index: null,
              track_id: null,
              is_locked: false,
              is_hidden: false,
            },
          ],
        },
        {name: 'missing.parquet', items: [{} as never]},
      ],
      classHints: {spike: {color: '#123456'}},
      diagnostics: [{code: 'badItem'}],
    });
    expect(result).toEqual({
      samples: 1,
      annotations: 2,
      classes: 1,
      unmatched: 1,
      invalid: 1,
    });
    const state = store.getState();
    expect(state.classes.map(c => [c.name, c.color])).toEqual([
      ['anomaly', '#ff0000'],
      ['spike', '#123456'],
    ]);
    const rows = state.annotations[state.samples[0].id];
    expect(rows.map(r => r.class_id)).toEqual(state.classes.map(c => c.id));
    expect(rows[0].is_locked).toBe(true);
    expect(state.loadRevision).toBe(before + 1);
  });
});

describe('clearAll', () => {
  it('empties the store but keeps the load revision moving', () => {
    const store = setup();
    clearAll(store);
    const state = store.getState();
    expect(state.samples).toEqual([]);
    expect(state.openSampleId).toBeNull();
    expect(state.loadRevision).toBe(1);
  });
});
