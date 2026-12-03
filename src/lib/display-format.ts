/** 숫자 · 길이 표시. 앱의 `lib/format.ts` 에서 편집기가 쓰는 것만 옮겨 둔 사본이다. */

export function formatDuration(milliseconds: number): string {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) {
    return '—';
  }
  if (milliseconds < 1000) {
    return `${Math.round(milliseconds)}ms`;
  }
  const totalSeconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  return `${seconds}s`;
}

/**
 * 조회수처럼 큰 수를 로케일에 맞춰 축약한다 — ko 는 "1.2만", en 은 "1.2K".
 * 1000 미만은 축약해도 짧아지지 않으므로 그대로 둔다.
 */
export function formatCount(value: number, locale?: string): string {
  const n = Math.max(0, Math.trunc(value));
  if (n < 1000) {
    return String(n);
  }
  try {
    return new Intl.NumberFormat(locale, {
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(n);
  } catch {
    // 알 수 없는 로케일 태그 — 축약 없이라도 읽히는 편이 낫다.
    return String(n);
  }
}
