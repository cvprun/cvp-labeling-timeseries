/**
 * Channel line colors, fixed by channel order so a channel keeps its color in
 * every view. No near-black or near-white entry — each must read on both the
 * light and the dark surface.
 */
export const TS_CHANNEL_COLORS: readonly string[] = [
  '#0070f3',
  '#0f9d8a',
  '#d97706',
  '#7928ca',
  '#e11d74',
  '#65a30d',
  '#0891b2',
  '#8b5cf6',
];

export function channelColor(index: number): string {
  return TS_CHANNEL_COLORS[
    ((index % TS_CHANNEL_COLORS.length) + TS_CHANNEL_COLORS.length) %
      TS_CHANNEL_COLORS.length
  ];
}

/** Color per channel name, in `metadata.ts` order. */
export function channelColors(names: readonly string[]): Record<string, string> {
  return Object.fromEntries(names.map((name, i) => [name, channelColor(i)]));
}
