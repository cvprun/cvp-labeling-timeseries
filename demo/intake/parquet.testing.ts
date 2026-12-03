/**
 * 시험 · E2E 준비물용 Parquet 쓰기. labeling.cvp.run 의 `lib/timeseries/parquet.ts` 에서 쓰기 쪽만 옮겼다.
 * 데모 앱은 Parquet 를 쓰지 않는다(메모리의 열을 그대로 준다).
 */
import {parquetWriteBuffer} from 'hyparquet-writer';

import type {
  TimeSeriesColumns,
  TimeSeriesSampleMeta,
} from '@cvprun/labeling-timeseries';

import {TS_PARQUET_META_KEY, TS_ROW_GROUP_SIZE} from '~/intake/constants';

export interface SeriesPayload {
  columns: TimeSeriesColumns;
  meta: TimeSeriesSampleMeta;
}

/** Column name the timestamp is stored under. */
export const TS_COLUMN = 'ts';

/** Encodes one series as a Parquet file. */
export function writeSeriesParquet(series: SeriesPayload): ArrayBuffer {
  const {columns, meta} = series;
  const ts = new BigInt64Array(columns.ts.length);
  for (let i = 0; i < ts.length; i++) ts[i] = BigInt(Math.round(columns.ts[i]));
  const columnData: Array<{
    name: string;
    data: ArrayLike<unknown>;
    type: 'TIMESTAMP' | 'DOUBLE' | 'STRING';
    nullable: boolean;
  }> = [{name: TS_COLUMN, data: ts, type: 'TIMESTAMP', nullable: false}];
  for (const channel of meta.channels) {
    const data = columns.channels[channel.name] ?? [];
    if (channel.dtype === 'str') {
      columnData.push({
        name: channel.name,
        data: Array.from(data as ArrayLike<unknown>),
        type: 'STRING',
        nullable: true,
      });
    } else {
      columnData.push({name: channel.name, data, type: 'DOUBLE', nullable: false});
    }
  }
  return parquetWriteBuffer({
    // hyparquet-writer types `data` as its own DecodedArray union.
    columnData: columnData as never,
    rowGroupSize: TS_ROW_GROUP_SIZE,
    kvMetadata: [{key: TS_PARQUET_META_KEY, value: JSON.stringify(meta)}],
  });
}

/** `metadata.ts` embedded in a normalized file, or null. */
