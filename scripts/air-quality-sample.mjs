/**
 * UCI Air Quality 를 데모 샘플로 만든다(`public/samples/air-quality/`). labeling.cvp.run 의 공식 데이터셋과 같은
 * 저장 규약을 따른다(그쪽 `scripts/official-assets/series.ts`): 열 0 `ts`(INT64 TIMESTAMP_MILLIS), 채널은
 * non-null DOUBLE(NaN = 결측), 파일 메타데이터 키 `cvp.ts` = 시리즈 메타.
 *
 *   ./node scripts/air-quality-sample.mjs <AirQualityUCI.csv> <출력 폴더>
 *
 * 입력은 <https://archive.ics.uci.edu/static/public/360/air+quality.zip> 안의 `AirQualityUCI.csv` 다. 세미콜론으로
 * 나누고 소수점이 쉼표이며, 결측은 `-200` 이다. 시각은 이탈리아 현지 시각인데 서머타임을 따르지 않으므로(서머타임
 * 시작일에도 02시가 있고 겹치는 시각이 없다) 고정 UTC+1(`Etc/GMT-1`)로 읽는다. 9할이 결측인 `NMHC(GT)` 는 뺀다.
 *
 * 만드는 것:
 * - `air-quality.parquet`: 1시간 간격 9,357행 · 채널 12개
 * - `thumb.png`: 첫 대상 채널(`C6H6(GT)`)의 스파크라인(labeling 의 시계열 썸네일과 같은 그림)
 */
import {Buffer} from 'node:buffer';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {argv, exit, stdout} from 'node:process';
import {crc32, deflateSync} from 'node:zlib';

import {parquetWriteBuffer} from 'hyparquet-writer';

const [input, outDir] = argv.slice(2);
if (!input || !outDir) {
  stdout.write(
    '사용법: ./node scripts/air-quality-sample.mjs <AirQualityUCI.csv> <출력 폴더>\n'
  );
  exit(1);
}

const SERIES_ID = 'air-quality';
const TIMEZONE = 'Etc/GMT-1';
const OFFSET_MS = 60 * 60 * 1000;
const MISSING = -200;
/** 원본 열 → 역할 · 단위. 분석기 측정값(GT) 중 벤젠을 대상으로, 나머지는 과거 공변량으로 둔다. */
const CHANNELS = [
  {column: 'CO(GT)', role: 'covariate_past', unit: 'mg/m³'},
  {column: 'PT08.S1(CO)', role: 'covariate_past'},
  {column: 'C6H6(GT)', role: 'target', unit: 'µg/m³'},
  {column: 'PT08.S2(NMHC)', role: 'covariate_past'},
  {column: 'NOx(GT)', role: 'covariate_past', unit: 'ppb'},
  {column: 'PT08.S3(NOx)', role: 'covariate_past'},
  {column: 'NO2(GT)', role: 'covariate_past', unit: 'µg/m³'},
  {column: 'PT08.S4(NO2)', role: 'covariate_past'},
  {column: 'PT08.S5(O3)', role: 'covariate_past'},
  {column: 'T', role: 'covariate_past', unit: '°C'},
  {column: 'RH', role: 'covariate_past', unit: '%'},
  {column: 'AH', role: 'covariate_past'},
];

const lines = readFileSync(input, 'latin1').split(/\r?\n/);
const header = lines[0].split(';');
const index = CHANNELS.map(c => {
  const i = header.indexOf(c.column);
  if (i < 0) throw new Error(`열이 없다: ${c.column}`);
  return i;
});

const ts = [];
const values = CHANNELS.map(() => []);
for (const line of lines.slice(1)) {
  const cells = line.split(';');
  const date = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(cells[0] ?? '');
  const time = /^(\d{2})\.(\d{2})\.(\d{2})$/.exec(cells[1] ?? '');
  if (!date || !time) continue;
  const wall = Date.UTC(+date[3], +date[2] - 1, +date[1], +time[1], +time[2], +time[3]);
  ts.push(wall - OFFSET_MS);
  index.forEach((i, k) => {
    const v = Number((cells[i] ?? '').trim().replace(',', '.'));
    values[k].push(Number.isFinite(v) && v !== MISSING ? v : NaN);
  });
}
for (let i = 1; i < ts.length; i++) {
  if (ts[i] <= ts[i - 1]) throw new Error(`시각이 오름차순이 아니다: ${i} 행`);
}
const channels = values.map(v => Float64Array.from(v));

const meta = {
  version: 1,
  series_id: SERIES_ID,
  timezone: TIMEZONE,
  start_ms: ts[0],
  end_ms: ts[ts.length - 1],
  rows: ts.length,
  interval_ms: OFFSET_MS,
  regular: true,
  channels: CHANNELS.map((c, k) => {
    let min = Infinity;
    let max = -Infinity;
    let nulls = 0;
    for (const v of channels[k]) {
      if (Number.isNaN(v)) nulls++;
      else {
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
    }
    return {
      name: c.column,
      role: c.role,
      dtype: 'f64',
      ...(c.unit ? {unit: c.unit} : {}),
      ...(Number.isFinite(min) ? {min, max} : {}),
      nulls,
    };
  }),
  // `source` 는 뺀다. 원본 시각은 일/월/년 · 시.분.초 라 `timestamp_format` 의 어느 값과도 맞지 않는다.
};

mkdirSync(outDir, {recursive: true});
const parquet = parquetWriteBuffer({
  columnData: [
    {
      name: 'ts',
      data: BigInt64Array.from(ts, t => BigInt(t)),
      type: 'TIMESTAMP',
      nullable: false,
    },
    ...CHANNELS.map((c, k) => ({
      name: c.column,
      data: channels[k],
      type: 'DOUBLE',
      nullable: false,
    })),
  ],
  rowGroupSize: 65_536,
  kvMetadata: [{key: 'cvp.ts', value: JSON.stringify(meta)}],
});
writeFileSync(join(outDir, `${SERIES_ID}.parquet`), Buffer.from(parquet));

// 썸네일: 투명 바탕에 옅은 띠와 2 px 선(labeling `src/worker/thumbnails/timeseries.ts` 의 `rasterizeSparkline`).
{
  const W = 512;
  const H = 256;
  const LINE = [0x00, 0x70, 0xf3];
  const target = channels[CHANNELS.findIndex(c => c.role === 'target')];
  const rgba = Buffer.alloc(W * H * 4);
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of target) {
    if (Number.isNaN(v)) continue;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const pad = (hi - lo) * 0.1;
  lo -= pad;
  hi += pad;
  const t0 = ts[0];
  const span = ts[ts.length - 1] - t0;
  const colMin = new Float64Array(W).fill(Infinity);
  const colMax = new Float64Array(W).fill(-Infinity);
  target.forEach((v, i) => {
    if (Number.isNaN(v)) return;
    const x = Math.min(W - 1, Math.floor(((ts[i] - t0) / span) * (W - 1)));
    const y = (H - 1) * (1 - (v - lo) / (hi - lo));
    colMin[x] = Math.min(colMin[x], y);
    colMax[x] = Math.max(colMax[x], y);
  });
  const plot = (x, y, alpha) => {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const o = (y * W + x) * 4;
    if (rgba[o + 3] >= alpha) return;
    rgba.set([...LINE, alpha], o);
  };
  let prev = null;
  for (let x = 0; x < W; x++) {
    if (!Number.isFinite(colMin[x])) {
      prev = null;
      continue;
    }
    for (let y = Math.round(colMax[x]); y < H; y++) plot(x, y, 28);
    let top = colMin[x];
    let bottom = colMax[x];
    if (prev !== null) {
      top = Math.min(top, prev);
      bottom = Math.max(bottom, prev);
    }
    for (let y = Math.floor(top) - 1; y <= Math.ceil(bottom); y++) {
      plot(x, y, 255);
      plot(x + 1, y, 255);
    }
    prev = (colMin[x] + colMax[x]) / 2;
  }
  const rows = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++)
    rgba.copy(rows, y * (1 + W * 4) + 1, y * W * 4, (y + 1) * W * 4);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  writeFileSync(
    join(outDir, 'thumb.png'),
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(rows, {level: 9})),
      chunk('IEND', Buffer.alloc(0)),
    ])
  );
}

stdout.write(`${outDir}: ${ts.length}행 · 채널 ${CHANNELS.length}개\n`);
