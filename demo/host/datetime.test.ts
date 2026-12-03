import {describe, expect, it} from 'vitest';

import {createDateTimeFormat} from '~/host/datetime';

describe('createDateTimeFormat', () => {
  const at = Date.UTC(2026, 0, 2, 3, 4, 5, 678);

  it('writes dates and times in the given time zone', () => {
    const utc = createDateTimeFormat('UTC');
    expect(utc.formatDate(at)).toBe('2026-01-02');
    expect(utc.formatDateTime(at)).toBe('2026-01-02 03:04:05');
    expect(createDateTimeFormat('Asia/Seoul').formatDateTime(at)).toBe(
      '2026-01-02 12:04:05'
    );
  });

  it('shortens the clock on request', () => {
    const utc = createDateTimeFormat('UTC');
    expect(utc.formatClock(at)).toBe('03:04:05');
    expect(utc.formatClock(at, {showSeconds: false})).toBe('03:04');
    expect(utc.formatClock(at, {fractionalDigits: 2})).toBe('03:04:05.67');
  });

  it('leaves non-finite values blank', () => {
    expect(createDateTimeFormat('UTC').formatDateTime(Number.NaN)).toBe('');
  });
});
