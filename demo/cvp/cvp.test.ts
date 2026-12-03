import {describe, expect, it} from 'vitest';

import type {AnnotationRow, TsClass, TsSample} from '@cvprun/labeling-timeseries';

import {buildCvp, cvpFileName} from '~/cvp/build';
import {looksLikeCvp, parseCvpJson, parseCvpText} from '~/cvp/parse';

const SAMPLES: TsSample[] = [
  {
    id: 's1',
    dataset_id: 'local',
    name: 'press.parquet',
    status: 'unlabeled',
    metadata: {},
    updated_at: 'u',
  },
  {
    id: 's2',
    dataset_id: 'local',
    name: 'pump.parquet',
    status: 'unlabeled',
    metadata: {},
    updated_at: 'u',
  },
];
const CLASSES: TsClass[] = [
  {
    id: 'c1',
    name: 'anomaly',
    color: '#e5484d',
    geometry_type: 'time_range',
    hotkey: '1',
  },
];
function row(id: string, geometry: unknown): AnnotationRow {
  return {
    id,
    class_id: 'c1',
    geometry_type: 'time_range',
    geometry,
    frame_index: null,
    track_id: null,
    is_locked: false,
    is_hidden: false,
  };
}
const ANNOTATIONS = {
  s1: [
    row('a', {start_ms: 0, end_ms: 10}),
    row('b', {start_ms: 5, end_ms: 5, kind: 'event'}),
  ],
  s2: [row('c', {start_ms: 1, end_ms: 2, channels: ['v']})],
};
const NOW = new Date('2026-12-03T00:00:00Z');

describe('buildCvp', () => {
  it('writes the CVP manifest with track_id', () => {
    const cvp = buildCvp(
      {samples: SAMPLES, classes: CLASSES, annotations: ANNOTATIONS},
      {now: NOW}
    );
    expect(cvp).toMatchObject({
      version: '1.0',
      exported_at: '2026-12-03T00:00:00.000Z',
      dataset: {id: 'local', name: 'cvp-labeling-timeseries'},
      classes: [
        {id: 'c1', name: 'anomaly', geometry_type: 'time_range', sort_order: 0},
      ],
    });
    expect(cvp.samples.map(s => [s.name, s.sample_type])).toEqual([
      ['press.parquet', 'time_series'],
      ['pump.parquet', 'time_series'],
    ]);
    expect(cvp.annotations).toHaveLength(3);
    expect(cvp.annotations[0]).toEqual({
      sample_name: 'press.parquet',
      class_name: 'anomaly',
      geometry_type: 'time_range',
      geometry: {start_ms: 0, end_ms: 10},
      frame_index: null,
      track_id: null,
      is_locked: false,
      is_hidden: false,
    });
  });

  it('holds only one sample on request', () => {
    const cvp = buildCvp(
      {samples: SAMPLES, classes: CLASSES, annotations: ANNOTATIONS},
      {sampleId: 's2'}
    );
    expect(cvp.samples.map(s => s.name)).toEqual(['pump.parquet']);
    expect(cvp.annotations.map(a => a.sample_name)).toEqual(['pump.parquet']);
  });

  it('names the file after the sample', () => {
    expect(cvpFileName()).toBe('cvp.json');
    expect(cvpFileName('press.parquet')).toBe('press.cvp.json');
  });
});

describe('parseCvpJson', () => {
  it('reads back what buildCvp wrote', () => {
    const cvp = buildCvp({
      samples: SAMPLES,
      classes: CLASSES,
      annotations: ANNOTATIONS,
    });
    const parsed = parseCvpJson(JSON.parse(JSON.stringify(cvp)));
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.classHints).toEqual({
      anomaly: {color: '#e5484d', geometry_type: 'time_range'},
    });
    expect(parsed.samples.map(s => [s.name, s.items.map(i => i.geometry)])).toEqual([
      [
        'press.parquet',
        [
          {start_ms: 0, end_ms: 10},
          {start_ms: 5, end_ms: 5, kind: 'event'},
        ],
      ],
      ['pump.parquet', [{start_ms: 1, end_ms: 2, channels: ['v']}]],
    ]);
  });

  it('ignores fields it does not know (as labeling.cvp.run does)', () => {
    const parsed = parseCvpJson({
      version: '1.0',
      x_labeling_3d: {'a.ply': {dimensions: []}},
      annotations: [
        {
          sample_name: 'a',
          class_name: 'k',
          geometry_type: 'time_range',
          geometry: {start_ms: 0, end_ms: 1},
          track_id: 't1',
          extra: true,
        },
      ],
    });
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.samples[0].items[0]).toEqual({
      class_name: 'k',
      geometry_type: 'time_range',
      geometry: {start_ms: 0, end_ms: 1},
      frame_index: null,
      track_id: 't1',
      is_locked: false,
      is_hidden: false,
    });
  });

  it('reports bad lines and files that are not CVP', () => {
    expect(parseCvpJson({annotations: [{sample_name: 'a'}]}).diagnostics).toEqual([
      {code: 'badItem'},
    ]);
    expect(parseCvpJson({}).diagnostics[0].code).toBe('manifestInvalid');
    expect(parseCvpText('{').diagnostics[0].code).toBe('manifestInvalid');
    expect(looksLikeCvp({annotations: []})).toBe(true);
    expect(looksLikeCvp([1])).toBe(false);
  });
});
