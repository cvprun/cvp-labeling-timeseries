import {describe, expect, it, vi} from 'vitest';

import {writeSeriesParquet} from '~/intake/parquet.testing';
import {filesToSeries, isSeriesFile, readSeriesFile} from '~/intake/timeseries';

// hyparquet-writer checks `instanceof Uint8Array`; jsdom's TextEncoder hands out
// arrays from another realm, so re-wrap them in this realm's Uint8Array.
class RealmTextEncoder extends TextEncoder {
  encode(input?: string): Uint8Array<ArrayBuffer> {
    return new Uint8Array(super.encode(input));
  }
}
vi.stubGlobal('TextEncoder', RealmTextEncoder);

function textFile(name: string, lines: string[]) {
  return new File([lines.join('\n')], name, {type: 'text/plain'});
}

describe('isSeriesFile', () => {
  it('takes CSV, Parquet and JSON Lines only', () => {
    expect(isSeriesFile('a.csv')).toBe(true);
    expect(isSeriesFile('a.parquet')).toBe(true);
    expect(isSeriesFile('a.jsonl')).toBe(true);
    expect(isSeriesFile('a.ndjson')).toBe(true);
    expect(isSeriesFile('a.json')).toBe(false);
    expect(isSeriesFile('a.png')).toBe(false);
  });
});

describe('readSeriesFile', () => {
  it('reads a CSV with a time column', async () => {
    const read = await readSeriesFile(
      textFile('press.csv', [
        'time,temp,state',
        '2026-01-01T00:00:00Z,1.5,on',
        '2026-01-01T00:00:01Z,2.5,on',
        '2026-01-01T00:00:02Z,3.5,off',
      ]),
      'UTC'
    );
    if (!Array.isArray(read)) throw new Error(read.reason);
    expect(read).toHaveLength(1);
    const [series] = read;
    expect(series.name).toBe('press.parquet');
    expect(series.file).toBe('press.csv');
    expect(series.meta.rows).toBe(3);
    expect(series.meta.start_ms).toBe(Date.UTC(2026, 0, 1));
    expect(series.meta.interval_ms).toBe(1000);
    expect(series.meta.channels.map(c => c.name)).toEqual(['temp', 'state']);
    expect([...(series.columns.channels.temp as Float64Array)]).toEqual([
      1.5, 2.5, 3.5,
    ]);
  });

  it('uses the row number as time when there is no time column', async () => {
    const read = await readSeriesFile(
      textFile('vib.csv', ['x,y', '1,10', '2,20', '3,30', '4,40']),
      'UTC'
    );
    if (!Array.isArray(read)) throw new Error(read.reason);
    const [series] = read;
    expect([...series.columns.ts]).toEqual([0, 1, 2, 3]);
    expect(series.meta.interval_ms).toBe(1);
    expect(series.meta.channels.map(c => c.name)).toEqual(['x', 'y']);
  });

  it('reads JSON Lines', async () => {
    const read = await readSeriesFile(
      textFile('log.jsonl', [
        '{"ts":"2026-01-01T00:00:00Z","v":1}',
        '{"ts":"2026-01-01T00:01:00Z","v":2}',
      ]),
      'UTC'
    );
    if (!Array.isArray(read)) throw new Error(read.reason);
    expect(read[0].meta.rows).toBe(2);
    expect(read[0].meta.interval_ms).toBe(60_000);
  });

  it('reads Parquet', async () => {
    const buf = writeSeriesParquet({
      meta: {
        version: 1,
        series_id: 's',
        timezone: 'UTC',
        start_ms: 0,
        end_ms: 2000,
        rows: 3,
        interval_ms: 1000,
        regular: true,
        channels: [{name: 'v', role: 'target', dtype: 'f64'}],
      },
      columns: {
        ts: Float64Array.from([0, 1000, 2000]),
        channels: {v: Float64Array.from([1, 2, 3])},
      },
    });
    const read = await readSeriesFile(new File([buf], 'pump.parquet'), 'UTC');
    if (!Array.isArray(read)) throw new Error(read.reason);
    expect(read[0].name).toBe('pump.parquet');
    expect([...(read[0].columns.channels.v as Float64Array)]).toEqual([1, 2, 3]);
  });

  it('makes one series per series id', async () => {
    const read = await readSeriesFile(
      textFile('fleet.csv', [
        'timestamp,machine_id,load',
        '2026-01-01T00:00:00Z,m1,1',
        '2026-01-01T00:00:00Z,m2,5',
        '2026-01-01T00:00:01Z,m1,2',
        '2026-01-01T00:00:01Z,m2,6',
      ]),
      'UTC'
    );
    if (!Array.isArray(read)) throw new Error(read.reason);
    expect(read.map(s => s.name).sort()).toEqual(['m1.parquet', 'm2.parquet']);
  });

  it('skips a file without numeric columns', async () => {
    const read = await readSeriesFile(
      textFile('names.csv', ['time,name', '2026-01-01,a', '2026-01-02,b']),
      'UTC'
    );
    expect(read).toEqual({file: 'names.csv', reason: 'noNumeric'});
  });

  it('skips an empty file', async () => {
    const read = await readSeriesFile(textFile('empty.csv', ['time,v']), 'UTC');
    expect(read).toEqual({file: 'empty.csv', reason: 'empty'});
  });
});

describe('filesToSeries', () => {
  it('collects series and skipped files', async () => {
    const result = await filesToSeries(
      [textFile('a.csv', ['v', '1', '2']), textFile('b.csv', ['name', 'x', 'y'])],
      'UTC'
    );
    expect(result.series.map(s => s.name)).toEqual(['a.parquet']);
    expect(result.skipped).toEqual([{file: 'b.csv', reason: 'noNumeric'}]);
  });
});
