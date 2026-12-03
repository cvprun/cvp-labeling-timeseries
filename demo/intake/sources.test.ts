import {describe, expect, it, vi} from 'vitest';

import {writeSeriesParquet} from '~/intake/parquet.testing';
import {sourceFor, sourceFormatOf, uniqueHeader, type TsBatch} from '~/intake/sources';

// hyparquet-writer checks `instanceof Uint8Array`; jsdom's TextEncoder hands out
// arrays from another realm, so re-wrap them in this realm's Uint8Array.
class RealmTextEncoder extends TextEncoder {
  encode(input?: string): Uint8Array<ArrayBuffer> {
    return new Uint8Array(super.encode(input));
  }
}
vi.stubGlobal('TextEncoder', RealmTextEncoder);

async function collect(file: File) {
  const src = sourceFor(file);
  const batches: TsBatch[] = [];
  const header = await src.scan(b => batches.push(b));
  const rows: unknown[][] = [];
  for (const b of batches) {
    for (let r = 0; r < b.length; r++) rows.push(b.columns.map(c => c[r]));
  }
  return {header, rows, preview: await src.preview(1)};
}

describe('sources', () => {
  it('names columns uniquely', () => {
    expect(uniqueHeader(['﻿a', 'a', '', ' b '])).toEqual(['a', 'a_2', 'column_3', 'b']);
    expect(sourceFormatOf('x.NDJSON')).toBe('jsonl');
    expect(sourceFormatOf('x.bin')).toBeNull();
  });

  it('reads CSV', async () => {
    const file = new File(['ts,v\n2026-01-01,1\n\n2026-01-02,2\n'], 'a.csv', {
      type: 'text/csv',
    });
    const {header, rows, preview} = await collect(file);
    expect(header).toEqual(['ts', 'v']);
    expect(rows).toEqual([
      ['2026-01-01', '1'],
      ['2026-01-02', '2'],
    ]);
    expect(preview.rows).toEqual([['2026-01-01', '1']]);
  });

  it('reads JSON Lines with the key union as header', async () => {
    const file = new File(['{"ts":1,"v":2}\n{"ts":2,"w":{"x":1}}\n'], 'a.jsonl');
    const {header, rows} = await collect(file);
    expect(header).toEqual(['ts', 'v', 'w']);
    expect(rows).toEqual([
      [1, 2, undefined],
      [2, undefined, '{"x":1}'],
    ]);
  });

  it('rejects malformed JSON Lines', async () => {
    const file = new File(['{"ts":1}\n[1]\n'], 'a.jsonl');
    await expect(sourceFor(file).scan(() => {})).rejects.toThrow(/line 2/);
  });

  it('reads Parquet', async () => {
    const buf = writeSeriesParquet({
      meta: {
        version: 1,
        series_id: 's',
        timezone: 'UTC',
        start_ms: 5,
        end_ms: 6,
        rows: 2,
        interval_ms: 1,
        regular: true,
        channels: [{name: 'v', role: 'target', dtype: 'f64'}],
      },
      columns: {
        ts: Float64Array.from([5, 6]),
        channels: {v: Float64Array.from([1, 2])},
      },
    });
    const {header, rows} = await collect(new File([buf], 'a.parquet'));
    expect(header).toEqual(['ts', 'v']);
    expect(rows).toEqual([
      [5, 1],
      [6, 2],
    ]);
  });
});
