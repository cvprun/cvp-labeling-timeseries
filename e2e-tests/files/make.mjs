/**
 * E2E 준비물을 만든다(`./node e2e-tests/files/make.mjs`). 결과 파일을 커밋한다. 값은 정해진 식이라 다시 돌려도
 * 같은 파일이 나온다.
 *
 * - press.csv: 시간 열 · 숫자 열 둘 · 문자열 열 하나, 1초 간격 300행
 * - vibration.csv: 시간 열 없음(행 번호가 시간), 200행
 * - log.jsonl: JSON Lines, 1분 간격 120행
 * - pump.parquet: Parquet(시간 · 숫자 열 하나), 1초 간격 240행
 * - fleet.csv: 시리즈 id 열(`machine_id`)로 샘플 둘
 * - photo.png: 모르는 파일(데모가 건너뛴다)
 */
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';

import {parquetWriteBuffer} from 'hyparquet-writer';

const DIR = import.meta.dirname;
const START = Date.UTC(2026, 0, 1);

function iso(ms) {
  return new Date(ms).toISOString().replace('.000Z', 'Z');
}

function write(name, text) {
  writeFileSync(join(DIR, name), text);
}

const round = v => Math.round(v * 1000) / 1000;

{
  const rows = ['time,temp,pressure,state'];
  for (let i = 0; i < 300; i++) {
    rows.push(
      [
        iso(START + i * 1000),
        round(20 + 5 * Math.sin(i / 20)),
        round(100 + 3 * Math.cos(i / 13)),
        Math.floor(i / 75) % 2 === 0 ? 'on' : 'off',
      ].join(',')
    );
  }
  write('press.csv', `${rows.join('\n')}\n`);
}

{
  const rows = ['x,y'];
  for (let i = 0; i < 200; i++)
    rows.push(`${round(Math.sin(i / 7))},${round(Math.cos(i / 11))}`);
  write('vibration.csv', `${rows.join('\n')}\n`);
}

{
  const lines = [];
  for (let i = 0; i < 120; i++) {
    lines.push(
      JSON.stringify({
        ts: iso(START + i * 60_000),
        load: round(50 + 10 * Math.sin(i / 9)),
      })
    );
  }
  write('log.jsonl', `${lines.join('\n')}\n`);
}

{
  const n = 240;
  const ts = new BigInt64Array(n);
  const flow = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    ts[i] = BigInt(START + i * 1000);
    flow[i] = round(3 + Math.sin(i / 15));
  }
  const buf = parquetWriteBuffer({
    columnData: [
      {name: 'ts', data: ts, type: 'TIMESTAMP', nullable: false},
      {name: 'flow', data: flow, type: 'DOUBLE', nullable: false},
    ],
  });
  writeFileSync(join(DIR, 'pump.parquet'), new Uint8Array(buf));
}

{
  const rows = ['timestamp,machine_id,load'];
  for (let i = 0; i < 100; i++) {
    for (const [id, base] of [
      ['m1', 10],
      ['m2', 40],
    ]) {
      rows.push(`${iso(START + i * 1000)},${id},${round(base + Math.sin(i / 8))}`);
    }
  }
  write('fleet.csv', `${rows.join('\n')}\n`);
}

// 8바이트 PNG 서명만 있는 파일. 데모는 이름의 확장자로 모르는 파일임을 안다.
writeFileSync(
  join(DIR, 'photo.png'),
  new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
);
