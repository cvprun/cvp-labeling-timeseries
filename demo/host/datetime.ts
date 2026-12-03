/**
 * 시각 표시. 브라우저 시간대에서 `YYYY-MM-DD HH:mm:ss` 꼴로 적는다(언어와 무관하게 같은 꼴).
 */
import type {TsDateTimeFormat} from '@cvprun/labeling-timeseries';

type Parts = Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', string>;

export function createDateTimeFormat(timeZone: string): TsDateTimeFormat {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = (value: number): Parts => {
    const out = {} as Parts;
    for (const p of fmt.formatToParts(new Date(value))) {
      if (p.type in {year: 1, month: 1, day: 1, hour: 1, minute: 1, second: 1}) {
        out[p.type as keyof Parts] = p.value;
      }
    }
    return out;
  };
  const date = (p: Parts) => `${p.year}-${p.month}-${p.day}`;
  const clock = (
    value: number,
    p: Parts,
    {
      showSeconds = true,
      fractionalDigits = 0,
    }: {showSeconds?: boolean; fractionalDigits?: number}
  ) => {
    let text = `${p.hour}:${p.minute}`;
    if (showSeconds) {
      text += `:${p.second}`;
      if (fractionalDigits > 0) {
        const ms = ((Math.floor(value) % 1000) + 1000) % 1000;
        text += `.${String(ms).padStart(3, '0').slice(0, Math.min(3, fractionalDigits))}`;
      }
    }
    return text;
  };
  return {
    formatDate: value => (Number.isFinite(value) ? date(parts(value)) : ''),
    formatDateTime: value => {
      if (!Number.isFinite(value)) return '';
      const p = parts(value);
      return `${date(p)} ${clock(value, p, {})}`;
    },
    formatClock: (value, overrides = {}) =>
      Number.isFinite(value) ? clock(value, parts(value), overrides) : '',
    timezone: timeZone,
  };
}
