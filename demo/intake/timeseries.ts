/**
 * 놓인 표 파일을 시리즈로 읽는다. 파일마다 열을 살피고(`profileColumns`) 역할을 추정해(`inferMapping`)
 * 정규화한다(`normalize`). 매핑 단계 화면이 없으므로 추정한 역할을 그대로 쓴다. 시간 열이 없으면 행 번호
 * (0, 1, 2 … ms)를 시간 열로 넣는다. 시리즈 id 열이 있으면 시리즈마다 샘플 하나다.
 */
import type {
  TimeSeriesColumns,
  TimeSeriesSampleMeta,
} from '@cvprun/labeling-timeseries';

import {TS_MAX_FILE_BYTES, TS_PROFILE_ROWS} from '~/intake/constants';
import {normalize, TsLimitError} from '~/intake/normalize';
import {
  inferMapping,
  profileColumns,
  validateMapping,
  type ColumnMapping,
} from '~/intake/schema';
import {
  sourceFor,
  sourceFormatOf,
  TsSourceError,
  type TsSource,
} from '~/intake/sources';

export interface IntakeSeries {
  /** 샘플 이름(`<시리즈 id>.parquet`). labeling.cvp.run 의 업로드와 같은 이름이라 CVP 파일이 서로 맞는다. */
  name: string;
  /** 시리즈를 읽은 파일. */
  file: string;
  columns: TimeSeriesColumns;
  meta: TimeSeriesSampleMeta;
}

export type IntakeSkipReason =
  'unsupported' | 'tooLarge' | 'empty' | 'noNumeric' | 'readFailed' | 'notCvp';

export interface IntakeSkip {
  file: string;
  reason: IntakeSkipReason;
  detail?: string;
}

export interface IntakeResult {
  series: IntakeSeries[];
  skipped: IntakeSkip[];
}

/** 시계열로 읽는 파일인가(CSV · TSV · Parquet · JSON Lines). */
export function isSeriesFile(name: string): boolean {
  return sourceFormatOf(name) !== null;
}

/** 브라우저의 시간대. 시간대 없는 시각 글자를 이 시간대의 벽시계로 읽는다. */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

const ROW_INDEX = 'row_index';

/** 맨 앞에 행 번호 열(0, 1, 2 …)을 더한 읽기. */
export function withRowIndex(source: TsSource, column: string): TsSource {
  return {
    ...source,
    async preview(rows) {
      const preview = await source.preview(rows);
      return {
        header: [column, ...preview.header],
        rows: preview.rows.map((row, i) => [i, ...row]),
      };
    },
    async scan(onBatch, signal) {
      let offset = 0;
      const header = await source.scan(batch => {
        const index = new Float64Array(batch.length);
        for (let i = 0; i < batch.length; i++) index[i] = offset + i;
        offset += batch.length;
        onBatch({length: batch.length, columns: [index, ...batch.columns]});
      }, signal);
      return [column, ...header];
    },
  };
}

function freeName(header: readonly string[], base: string): string {
  let name = base;
  for (let n = 2; header.includes(name); n++) name = `${base}_${n}`;
  return name;
}

interface Plan {
  source: TsSource;
  mapping: ColumnMapping;
}

/** 열 역할을 정한다. 시간 열을 못 찾거나 읽지 못하면 행 번호 열을 시간 열로 쓴다. */
async function planFile(
  file: File,
  timezone: string
): Promise<Plan | IntakeSkipReason> {
  const source = sourceFor(file);
  const {header, rows} = await source.preview(TS_PROFILE_ROWS);
  if (rows.length === 0) return 'empty';
  const profiles = profileColumns(header, rows);
  const mapping = inferMapping(profiles, timezone);
  const issues = validateMapping(mapping, profiles).map(issue => issue.code);
  if (issues.includes('no_target')) return 'noNumeric';
  if (!issues.includes('no_timestamp') && !issues.includes('timestamp_unparsable')) {
    return {source, mapping};
  }

  const column = freeName(header, ROW_INDEX);
  const indexed = withRowIndex(source, column);
  const roles = {...mapping.roles, [column]: 'timestamp' as const};
  for (const name of header) {
    if (roles[name] === 'timestamp') roles[name] = 'ignore';
  }
  return {
    source: indexed,
    mapping: {...mapping, roles, timestampFormat: 'epoch_ms', timezone: 'UTC'},
  };
}

/** 파일 하나를 시리즈들로 읽는다. 읽지 못하면 까닭을 돌려준다. */
export async function readSeriesFile(
  file: File,
  timezone: string = browserTimeZone()
): Promise<IntakeSeries[] | IntakeSkip> {
  if (file.size > TS_MAX_FILE_BYTES) return {file: file.name, reason: 'tooLarge'};
  try {
    const plan = await planFile(file, timezone);
    if (typeof plan === 'string') return {file: file.name, reason: plan};
    const result = await normalize({sources: [plan.source], mapping: plan.mapping});
    const series = result.series.filter(s => s.meta.rows > 0);
    if (series.length === 0) return {file: file.name, reason: 'empty'};
    return series.map(s => ({
      name: s.sampleName,
      file: file.name,
      columns: s.columns,
      meta: s.meta,
    }));
  } catch (err) {
    if (err instanceof TsSourceError && err.code === 'empty') {
      return {file: file.name, reason: 'empty'};
    }
    const detail =
      err instanceof TsLimitError || err instanceof Error ? err.message : String(err);
    return {file: file.name, reason: 'readFailed', detail};
  }
}

/** 여러 파일을 차례로 읽는다. */
export async function filesToSeries(
  files: readonly File[],
  timezone: string = browserTimeZone()
): Promise<IntakeResult> {
  const out: IntakeResult = {series: [], skipped: []};
  for (const file of files) {
    const read = await readSeriesFile(file, timezone);
    if (Array.isArray(read)) out.series.push(...read);
    else out.skipped.push(read);
  }
  return out;
}
