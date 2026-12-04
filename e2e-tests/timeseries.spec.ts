import {readFileSync} from 'node:fs';

import type {Page} from '@playwright/test';

import {fixture, dropFiles} from './files';
import {expect, test} from './fixtures';

interface Cvp {
  classes: {name: string}[];
  samples: {name: string}[];
  annotations: {
    sample_name: string;
    class_name: string;
    geometry: {start_ms: number; end_ms: number};
  }[];
}

async function waitForEditor(page: Page) {
  await expect(page.getByTestId('ts-overlay')).toBeVisible();
}

async function createClass(page: Page, name: string) {
  await page.getByRole('button', {name: '클래스', exact: true}).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', {name: '이름', exact: true}).fill(name);
  await dialog.getByRole('button', {name: '더하기'}).click();
  await expect(dialog.getByRole('textbox', {name: `이름 · ${name}`})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}

async function drawRange(page: Page, from: number, to: number) {
  const overlay = page.getByTestId('ts-overlay');
  const box = await overlay.boundingBox();
  if (!box) throw new Error('no overlay box');
  await page.keyboard.press('r');
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * from, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * to, y, {steps: 8});
  await page.mouse.up();
}

async function exportAll(page: Page): Promise<Cvp> {
  const download = page.waitForEvent('download');
  await page.getByRole('button', {name: '모두 내보내기'}).click();
  const file = await (await download).path();
  return JSON.parse(readFileSync(file, 'utf8')) as Cvp;
}

test('labels a dropped CSV, exports it and resumes from the export', async ({
  page,
  problems,
}) => {
  await page.goto('/');
  await dropFiles(page, [fixture('press.csv')]);
  await waitForEditor(page);
  await expect(page.getByText('샘플 1개를 더했습니다.')).toBeVisible();

  await createClass(page, 'anomaly');
  await drawRange(page, 0.3, 0.5);
  await expect(page.getByText('저장됨')).toBeVisible();

  const cvp = await exportAll(page);
  expect(cvp.samples.map(s => s.name)).toEqual(['press.parquet']);
  expect(cvp.classes.map(c => c.name)).toEqual(['anomaly']);
  expect(cvp.annotations).toHaveLength(1);
  const [range] = cvp.annotations;
  expect(range).toMatchObject({sample_name: 'press.parquet', class_name: 'anomaly'});
  expect(range.geometry.end_ms).toBeGreaterThan(range.geometry.start_ms);

  // 새로 고치면 사라진다. 내보낸 파일을 원본보다 먼저 놓아도 이어서 작업한다.
  await page.reload();
  await expect(page.getByText(/끌어다 놓으면/)).toBeVisible();
  await dropFiles(page, [
    {name: 'cvp.json', content: JSON.stringify(cvp)},
    fixture('press.csv'),
  ]);
  await waitForEditor(page);
  await expect(page.getByText('라벨 1개를 불러왔습니다.')).toBeVisible();
  await expect(page.getByText('라벨 1', {exact: true})).toBeVisible();
  const again = await exportAll(page);
  expect(again.annotations.map(a => a.geometry)).toEqual([range.geometry]);
  expect(problems.errors).toEqual([]);
});

test('asks before leaving with unexported work', async ({page}) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles(fixture('press.csv'));
  await waitForEditor(page);
  await createClass(page, 'spike');
  await drawRange(page, 0.6, 0.7);
  await expect(page.getByText('저장됨')).toBeVisible();

  const dialog = page.waitForEvent('dialog');
  await page.close({runBeforeUnload: true});
  const shown = await dialog;
  expect(shown.type()).toBe('beforeunload');
  await shown.accept();
});

test('opens Parquet, JSON Lines and a CSV without a time column', async ({page}) => {
  await page.goto('/');
  await page
    .getByTestId('file-input')
    .setInputFiles([
      fixture('pump.parquet'),
      fixture('log.jsonl'),
      fixture('vibration.csv'),
    ]);
  await waitForEditor(page);
  await expect(page.getByText('샘플 3개를 더했습니다.')).toBeVisible();
  const select = page.getByRole('combobox', {name: '샘플'});
  await expect(select.getByRole('option')).toHaveText([
    'pump.parquet',
    'log.parquet',
    'vibration.parquet',
  ]);
  for (const name of ['log.parquet', 'vibration.parquet']) {
    await select.selectOption({label: name});
    await waitForEditor(page);
  }
  // 시간 열이 없으면 행 번호(0 … 199 ms)가 시간이다.
  await expect(page.getByText('200', {exact: true})).toBeVisible();
});

test('makes one sample per series id', async ({page}) => {
  await page.goto('/');
  await dropFiles(page, [fixture('fleet.csv')]);
  await waitForEditor(page);
  await expect(
    page.getByRole('combobox', {name: '샘플'}).getByRole('option')
  ).toHaveText(['m1.parquet', 'm2.parquet']);
});

test('skips unknown files and repeated names', async ({page}) => {
  await page.goto('/');
  await dropFiles(page, [fixture('photo.png'), fixture('press.csv')]);
  await waitForEditor(page);
  await expect(
    page.getByText(/파일 1개를 열지 못했습니다: photo\.png \(모르는 형식\)/)
  ).toBeVisible();
  await dropFiles(page, [fixture('press.csv')]);
  await expect(page.getByText('같은 이름의 샘플 1개는 건너뛰었습니다.')).toBeVisible();
});

test('opens a demo sample from the empty state', async ({page}) => {
  await page.goto('/');
  await expect(page.getByRole('link', {name: 'CVP 홈페이지'})).toHaveAttribute(
    'href',
    'https://www.cvp.run'
  );
  await page.getByRole('button', {name: /UCI Occupancy Detection/}).click();
  await waitForEditor(page);
  await expect(
    page.getByRole('combobox', {name: '샘플'}).getByRole('option')
  ).toHaveCount(3);
  await expect(page.getByText('샘플 3개를 더했습니다.')).toBeVisible();
  // 원본의 재실 · 빈 방 구간이 함께 붙는다. 첫 시리즈(occupancy-training)에는 41개가 있다.
  await expect(page.getByText('라벨 117개를 불러왔습니다.')).toBeVisible();
  await expect(page.getByText('라벨 41', {exact: true})).toBeVisible();
});

test('opens the Air Quality sample with its twelve channels', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name: /UCI Air Quality/}).click();
  await waitForEditor(page);
  await expect(page.getByText('샘플 1개를 더했습니다.')).toBeVisible();
  await expect(
    page.getByRole('combobox', {name: '샘플'}).locator('option:checked')
  ).toHaveText('air-quality.parquet');
  // 원본 13개 중 9할이 결측인 NMHC(GT) 를 뺀 12개.
  await expect(
    page.getByRole('checkbox', {name: /^(CO|PT08|C6H6|NOx|NO2|T|RH|AH)\b/})
  ).toHaveCount(12);
});

test('switches language and theme, and hides the sample status', async ({page}) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles(fixture('press.csv'));
  await waitForEditor(page);
  await page.getByRole('combobox', {name: '언어'}).click();
  await page.getByRole('option', {name: 'English'}).click();
  await expect(page.getByRole('button', {name: 'Export all'})).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('combobox', {name: 'Theme'}).click();
  await page.getByRole('option', {name: 'Dark'}).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  // 데모는 작업 상태 묶음을 주지 않는다. 상태를 바꾸는 단추가 없다.
  await expect(
    page.getByRole('button', {name: /status|labeled|reviewed/i})
  ).toHaveCount(0);
});
