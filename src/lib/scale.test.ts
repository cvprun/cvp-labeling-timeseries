import {describe, expect, it} from 'vitest';

import {makeScale, niceTicks, tickStep} from '@/lib/scale';

describe('scale', () => {
  it('maps ms to px and back', () => {
    const s = makeScale(1000, 2000, 50, 500);
    expect(s.toX(1500)).toBe(300);
    expect(s.toMs(300)).toBe(1500);
  });

  it('picks a step for the density', () => {
    expect(tickStep(0, 3_600_000, 600)).toBe(15 * 60_000);
    expect(tickStep(0, 7 * 86_400_000, 700)).toBe(86_400_000);
  });

  it('aligns hourly ticks to local wall clock', () => {
    const from = Date.UTC(2026, 8, 1, 0, 30); // 09:30 in Seoul
    const ticks = niceTicks(from, from + 6 * 3_600_000, 400, 'Asia/Seoul');
    // Seoul is +9: local hours fall on UTC hours.
    for (const t of ticks) expect(t.ms % 3_600_000).toBe(0);
    const india = niceTicks(from, from + 6 * 3_600_000, 400, 'Asia/Kolkata');
    // India is +5:30: local hours fall on UTC half hours.
    for (const t of india) expect(t.ms % 3_600_000).toBe(1_800_000);
  });

  it('puts daily ticks on local midnight', () => {
    const from = Date.UTC(2026, 8, 1);
    const ticks = niceTicks(from, from + 7 * 86_400_000, 700, 'Asia/Seoul');
    expect(ticks.length).toBeGreaterThanOrEqual(6);
    for (const t of ticks) {
      expect(t.dayStart).toBe(true);
      expect((t.ms + 9 * 3_600_000) % 86_400_000).toBe(0);
    }
  });

  // 날짜 눈금을 UTC 달력 날짜로 읽는다(시험의 시간대가 UTC 다).
  const dates = (from: number, to: number, width: number) =>
    niceTicks(from, to, width, 'UTC').map(t =>
      new Date(t.ms).toISOString().slice(0, 10)
    );

  it('puts monthly ticks only on the 1st, never also on the 31st', () => {
    // 4달 반이 900 px 이면 간격이 한 달이다. 예전에는 1일과 31일에 모두 눈금이 서서 글자가 겹쳤다.
    expect(dates(Date.UTC(2016, 0, 11), Date.UTC(2016, 4, 27), 900)).toEqual([
      '2016-02-01',
      '2016-03-01',
      '2016-04-01',
      '2016-05-01',
    ]);
  });

  it('widens to several months for a long range', () => {
    // 1년 남짓이 800 px 이면 두 달 간격(1 · 3 · 5 · … 월)이다.
    expect(dates(Date.UTC(2004, 2, 10), Date.UTC(2005, 3, 4), 800)).toEqual([
      '2004-05-01',
      '2004-07-01',
      '2004-09-01',
      '2004-11-01',
      '2005-01-01',
      '2005-03-01',
    ]);
    expect(dates(Date.UTC(2000, 0, 1), Date.UTC(2010, 0, 1), 800)).toEqual(
      Array.from({length: 11}, (_, k) => `${2000 + k}-01-01`)
    );
  });

  it('leaves out a weekly tick that would crowd the next 1st', () => {
    // 2024-01-29 · 2024-02-29 는 다음 달 1일과 3일 · 1일 차이라 빠진다.
    expect(dates(Date.UTC(2024, 0, 1), Date.UTC(2024, 2, 1), 1000)).toEqual([
      '2024-01-01',
      '2024-01-08',
      '2024-01-15',
      '2024-01-22',
      '2024-02-01',
      '2024-02-08',
      '2024-02-15',
      '2024-02-22',
      '2024-03-01',
    ]);
  });

  it('returns nothing for an empty range', () => {
    expect(niceTicks(5, 5, 100, 'UTC')).toEqual([]);
  });
});
