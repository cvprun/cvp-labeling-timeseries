/**
 * 리소스 대시보드 차트 색상.
 *
 * 카테고리 슬롯은 검증된 3색만 쓴다 — 라이트/다크 양쪽에서 all-pairs CVD ΔE ≥ 9,
 * normal-vision ΔE ≥ 20 을 통과하는 조합이다. 4번째 색부터는 이 기준을 못 맞추므로
 * 한 패널에 3개를 넘는 시리즈가 필요하면 패널을 쪼갠다(small multiples).
 *
 * 라이트 모드의 aqua 는 흰 표면 대비 2.82:1 로 3:1 미만이다. 범례에 현재값을
 * 항상 글자로 표시하는 것이 그 완화책이라, 범례 없는 차트에는 aqua 를 쓰지 않는다.
 */

export interface SysChartTheme {
  /** 카테고리 시리즈 색 3종 (고정 순서 — 시리즈 정체성에 묶는다). */
  series: [string, string, string];
  /** 눈금선. 표면에서 한 단계만 떨어진 헤어라인. */
  grid: string;
  /** 축 글자색. */
  axis: string;
  /** 크로스헤어 세로선. */
  cursor: string;
}

const LIGHT: SysChartTheme = {
  series: ['#2a78d6', '#eb6834', '#1baf7a'],
  grid: '#ebebeb',
  axis: '#4d4d4d',
  cursor: '#9c9c9c',
};

/**
 * 크롬(grid/axis/cursor)은 표면에 묶여 있다. 다크 표면이 Geist 무채색으로
 * 바뀌면서 기존의 푸른 기 도는 회색은 화면에서 혼자 색을 띠었다 — 카드
 * #1f1f1f 위에서 라이트의 #ebebeb 와 같은 정도로 은은한 무채색 단계로 맞춘다.
 * 축 글자는 Geist gray-900, 커서는 gray-800. 시리즈 3색은 CVD 검증을 통과한
 * 조합이라 그대로 둔다(카드 대비 4:1 이상으로 여유가 있다).
 */
const DARK: SysChartTheme = {
  series: ['#3987e5', '#d95926', '#199e70'],
  grid: '#333333',
  axis: '#a1a1a1',
  cursor: '#7d7d7d',
};

export function sysChartTheme(dark: boolean): SysChartTheme {
  return dark ? DARK : LIGHT;
}

/** 시리즈 인덱스 → 색. 정체성에 고정되므로 필터링해도 색이 바뀌지 않는다. */
export function seriesColor(theme: SysChartTheme, index: number): string {
  return theme.series[index] ?? theme.series[theme.series.length - 1];
}
