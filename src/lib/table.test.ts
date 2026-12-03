import {describe, expect, it} from 'vitest';

import {
  labelsCovering,
  rowWindow,
  selectionGeometry,
  TABLE_CSV_MAX_ROWS,
  TableCsvLimitError,
  tableCsv,
} from '@/lib/table';

const ts = Float64Array.from([0, 10, 20, 30, 40]);

function label(start_ms: number, end_ms: number, isHidden = false) {
  return {geometry: {start_ms, end_ms}, isHidden};
}

describe('rowWindow', () => {
  it('includes both range ends', () => {
    expect(rowWindow(ts, [10, 30])).toEqual({start: 1, end: 4});
  });

  it('excludes rows between samples', () => {
    expect(rowWindow(ts, [11, 29])).toEqual({start: 2, end: 3});
  });

  it('takes every row without a range', () => {
    expect(rowWindow(ts, null)).toEqual({start: 0, end: 5});
  });

  it('is empty when no row falls inside', () => {
    const w = rowWindow(ts, [11, 19]);
    expect(w.end - w.start).toBe(0);
    expect(rowWindow(ts, [100, 200])).toEqual({start: 5, end: 5});
  });
});

describe('labelsCovering', () => {
  it('drops labels outside the window and hidden ones', () => {
    const labels = [label(0, 5), label(50, 60), label(10, 30, true), label(15, 25)];
    const index = labelsCovering(labels, 10, 40);
    expect(index.at(20)).toEqual([3]);
    expect(index.at(0)).toEqual([]);
  });

  it('matches an event only at its instant', () => {
    const index = labelsCovering([label(20, 20)], 0, 40);
    expect(index.at(20)).toEqual([0]);
    expect(index.at(10)).toEqual([]);
  });

  it('lists overlapping labels by start time', () => {
    const labels = [label(15, 40), label(0, 30), label(20, 20)];
    expect(labelsCovering(labels, 0, 40).at(20)).toEqual([1, 0, 2]);
  });
});

describe('selectionGeometry', () => {
  it('orders the ends', () => {
    expect(selectionGeometry(ts, 3, 1)).toEqual({start_ms: 10, end_ms: 30});
  });

  it('makes one row an event', () => {
    expect(selectionGeometry(ts, 2, 2)).toEqual({
      start_ms: 20,
      end_ms: 20,
      kind: 'event',
    });
  });
});

describe('tableCsv', () => {
  it('writes header, values, blanks and labels', () => {
    const csv = tableCsv({
      ts,
      start: 1,
      end: 3,
      channels: [
        {name: 'temp', values: Float64Array.from([1, 2.5, NaN, 4, 5])},
        {name: 'note, "x"', values: [null, 'a,b', null, 'say "hi"', null]},
      ],
      labelNames: i => (i === 1 ? ['on', 'peak'] : []),
    });
    expect(csv.split('\n')).toEqual([
      'timestamp,ts_ms,temp,"note, ""x""",labels',
      '1970-01-01T00:00:00.010Z,10,2.5,"a,b",on;peak',
      '1970-01-01T00:00:00.020Z,20,,,',
      '',
    ]);
  });

  it('refuses more rows than the limit', () => {
    const big = {length: TABLE_CSV_MAX_ROWS + 1} as ArrayLike<number>;
    expect(() =>
      tableCsv({
        ts: big,
        start: 0,
        end: TABLE_CSV_MAX_ROWS + 1,
        channels: [],
        labelNames: () => [],
      })
    ).toThrow(TableCsvLimitError);
  });
});
