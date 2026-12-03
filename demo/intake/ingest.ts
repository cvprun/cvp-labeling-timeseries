/**
 * 놓인 파일을 스토어에 넣는다. 시계열 파일을 모두 샘플로 더한 뒤에 `.json`(CVP)을 적용한다. 그래야 놓인
 * 순서와 무관하게 CVP 의 라벨이 같은 이름의 샘플을 찾는다.
 */
import {parseCvpText, looksLikeCvp} from '~/cvp/parse';
import {addSeries, applyCvp, type ApplyCvpResult} from '~/host/actions';
import type {DemoState, Store} from '~/host/store';
import {
  browserTimeZone,
  filesToSeries,
  isSeriesFile,
  type IntakeSkip,
} from '~/intake/timeseries';

export interface IngestSummary {
  added: number;
  duplicates: string[];
  skipped: IntakeSkip[];
  /** CVP 파일을 하나라도 적용했으면 그 합계. */
  cvp: ApplyCvpResult | null;
}

export function isCvpFile(name: string): boolean {
  return /\.json$/i.test(name);
}

async function readCvp(file: File) {
  const text = await file.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  return looksLikeCvp(json) ? parseCvpText(text) : null;
}

export async function ingestFiles(
  store: Store<DemoState>,
  files: readonly File[],
  timezone: string = browserTimeZone()
): Promise<IngestSummary> {
  const seriesFiles = files.filter(f => isSeriesFile(f.name));
  const cvpFiles = files.filter(f => isCvpFile(f.name));
  const skipped: IntakeSkip[] = files
    .filter(f => !isSeriesFile(f.name) && !isCvpFile(f.name))
    .map(f => ({file: f.name, reason: 'unsupported'}));

  const read = await filesToSeries(seriesFiles, timezone);
  skipped.push(...read.skipped);
  const {added, duplicates} = addSeries(store, read.series);

  let cvp: ApplyCvpResult | null = null;
  for (const file of cvpFiles) {
    const parsed = await readCvp(file);
    if (!parsed) {
      skipped.push({file: file.name, reason: 'notCvp'});
      continue;
    }
    const applied = applyCvp(store, parsed);
    cvp = cvp
      ? {
          samples: cvp.samples + applied.samples,
          annotations: cvp.annotations + applied.annotations,
          classes: cvp.classes + applied.classes,
          unmatched: cvp.unmatched + applied.unmatched,
          invalid: cvp.invalid + applied.invalid,
        }
      : applied;
  }
  return {added, duplicates, skipped, cvp};
}
