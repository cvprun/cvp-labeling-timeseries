import {describe, expect, it} from 'vitest';

import {TS_MAX_ROWS} from '~/intake/constants';

import {
  intervalOf,
  normalize,
  resample,
  seriesStem,
  TsLimitError,
} from '~/intake/normalize';
import {inferMapping, profileColumns, type ColumnMapping} from '~/intake/schema';

import type {TsBatch, TsSource} from '~/intake/sources';

function memorySource(
  header: string[],
  rows: unknown[][],
  name = 'line.csv'
): TsSource {
  return {
    format: 'csv',
    name,
    size: 0,
    preview: async n => ({header, rows: rows.slice(0, n)}),
    scan: async onBatch => {
      const batch: TsBatch = {
        length: rows.length,
        columns: header.map((_, c) => rows.map(r => r[c])),
      };
      onBatch(batch);
      return header;
    },
  };
}

const HEADER = ['ts', 'id', 'temp', 'state', 'line'];
const ROWS: unknown[][] = [
  ['2026-09-01T00:02:00Z', 'a', '3', 'run', 'L1'],
  ['2026-09-01T00:00:00Z', 'a', '1', 'run', 'L1'],
  ['2026-09-01T00:01:00Z', 'a', 'x', '', 'L1'],
  ['2026-09-01T00:01:00Z', 'a', '2', 'stop', 'L2'],
  ['bad', 'a', '9', 'run', 'L1'],
  ['2026-09-01T00:00:00Z', 'b/c', '5', 'run', ''],
];

function mappingFor(): ColumnMapping {
  const m = inferMapping(profileColumns(HEADER, ROWS), 'UTC');
  // 'bad' keeps the ts column under the 90% auto-detect share; map it by hand.
  return {
    ...m,
    timestampFormat: 'iso8601',
    roles: {
      ...m.roles,
      ts: 'timestamp',
      temp: 'target',
      state: 'covariate_known',
      line: 'static',
    },
  };
}

describe('normalize', () => {
  it('splits, sorts, dedupes and records metadata', async () => {
    const result = await normalize({
      sources: [memorySource(HEADER, ROWS)],
      mapping: mappingFor(),
    });
    expect(result.rows).toBe(6);
    expect(result.warnings.badTimestamps).toBe(1);
    expect(result.warnings.duplicates).toBe(1);
    expect(result.warnings.staticConflicts).toEqual(['line']);
    const a = result.series.find(s => s.seriesId === 'a')!;
    expect(Array.from(a.columns.ts)).toEqual([
      Date.UTC(2026, 8, 1, 0, 0),
      Date.UTC(2026, 8, 1, 0, 1),
      Date.UTC(2026, 8, 1, 0, 2),
    ]);
    // The later duplicate row (temp 2, state stop) wins.
    expect(Array.from(a.columns.channels.temp as Float64Array)).toEqual([1, 2, 3]);
    expect(a.columns.channels.state).toEqual(['run', 'stop', 'run']);
    expect(a.meta.interval_ms).toBe(60_000);
    expect(a.meta.regular).toBe(true);
    expect(a.meta.channels.find(c => c.name === 'temp')).toMatchObject({
      dtype: 'f64',
      role: 'target',
      min: 1,
      max: 3,
      nulls: 0,
    });
    expect(a.meta.channels.find(c => c.name === 'state')).toMatchObject({
      dtype: 'str',
      values: ['run', 'stop'],
    });
    expect(a.meta.static).toEqual({line: 'L1'});
    expect(a.meta.source).toMatchObject({mapping: {timestamp: 'ts', series_id: 'id'}});
    const b = result.series.find(s => s.seriesId === 'b/c')!;
    expect(b.sampleName).toBe('b-c.parquet');
  });

  it('uses the file name when there is no series id column', async () => {
    const mapping = mappingFor();
    const result = await normalize({
      sources: [memorySource(HEADER, ROWS.slice(0, 2), 'press-07.csv')],
      mapping: {...mapping, roles: {...mapping.roles, id: 'ignore'}},
    });
    expect(result.series.map(s => s.sampleName)).toEqual(['press-07.parquet']);
  });

  it('merges one series across files and fills missing channels', async () => {
    const mapping = mappingFor();
    const week2 = memorySource(
      ['ts', 'id', 'state'],
      [['2026-09-08T00:00:00Z', 'a', 'run']],
      'w2.csv'
    );
    const result = await normalize({
      sources: [memorySource(HEADER, ROWS.slice(0, 2), 'w1.csv'), week2],
      mapping,
    });
    expect(result.series).toHaveLength(1);
    const a = result.series[0];
    expect(a.meta.rows).toBe(3);
    expect(a.meta.source?.file).toBe('w1.csv, w2.csv');
    const temp = a.columns.channels.temp as Float64Array;
    expect(Number.isNaN(temp[2])).toBe(true);
  });

  it('rejects a file without the timestamp column', async () => {
    await expect(
      normalize({
        sources: [memorySource(HEADER, ROWS), memorySource(['x'], [['1']], 'bad.csv')],
        mapping: mappingFor(),
      })
    ).rejects.toThrow(/bad.csv/);
  });

  it('resamples with bucket means', async () => {
    const out = resample(
      Float64Array.from([0, 30_000, 60_000, 90_000]),
      [Float64Array.from([1, 3, NaN, 5])],
      [['a', null, 'b', 'c']],
      60_000
    );
    expect(Array.from(out.ts)).toEqual([0, 60_000]);
    expect(Array.from(out.nums[0])).toEqual([2, 5]);
    expect(out.strs[0]).toEqual(['a', 'c']);
  });

  it('computes irregular intervals', () => {
    expect(intervalOf(Float64Array.from([0, 10, 20, 35]))).toEqual({
      interval: 10,
      regular: false,
    });
    expect(intervalOf(Float64Array.from([0]))).toEqual({
      interval: null,
      regular: false,
    });
  });

  it('throws on the row limit without reading further', async () => {
    const huge: TsSource = {
      format: 'csv',
      name: 'x.csv',
      size: 0,
      preview: async () => ({header: ['ts', 'v'], rows: []}),
      scan: async onBatch => {
        const n = TS_MAX_ROWS + 1;
        const ts = new Array(n);
        for (let i = 0; i < n; i++) ts[i] = i;
        onBatch({length: n, columns: [ts, new Array(n).fill(1)]});
        return ['ts', 'v'];
      },
    };
    await expect(
      normalize({
        sources: [huge],
        mapping: {
          roles: {ts: 'timestamp', v: 'target'},
          timezone: 'UTC',
          timestampFormat: 'epoch_ms',
          resample: 'none',
          units: {},
        },
      })
    ).rejects.toBeInstanceOf(TsLimitError);
  });

  it('cleans series stems', () => {
    expect(seriesStem(' a/b\\c ')).toBe('a-b-c');
    expect(seriesStem('   ')).toBe('series');
  });
});
