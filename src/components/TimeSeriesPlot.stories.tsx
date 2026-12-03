import TimeSeriesPlot from '@/components/TimeSeriesPlot';

import type {Meta, StoryObj} from '@storybook/react-vite';

const N = 10_080;
const ts = Float64Array.from({length: N}, (_, i) => Date.UTC(2026, 8, 1) + i * 60_000);
const temp = Float64Array.from(
  {length: N},
  (_, i) =>
    62 + 6 * Math.sin((2 * Math.PI * i) / 1440) + (i > 6300 && i < 6900 ? 12 : 0)
);
const vib = Float64Array.from(
  {length: N},
  (_, i) => 2 + 0.4 * Math.sin(i / 90) + (i > 6500 && i < 6700 ? 2.5 : 0)
);

const meta: Meta<typeof TimeSeriesPlot> = {
  title: 'EditorTimeSeries/TimeSeriesPlot',
  component: TimeSeriesPlot,
  args: {
    ts,
    channels: [
      {name: 'temp_c', color: '#0070f3', values: temp},
      {name: 'vibration_rms', color: '#0f9d8a', values: vib},
    ],
    range: [ts[0], ts[N - 1]],
    height: 320,
    timeZone: 'Asia/Seoul',
    formatTick: (ms: number, dayStart: boolean) =>
      new Date(ms).toISOString().slice(dayStart ? 5 : 11, dayStart ? 10 : 16),
  },
  decorators: [
    Story => (
      <div style={{width: 820}}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof TimeSeriesPlot>;

export const Normalized: Story = {};
export const SharedAxis: Story = {args: {normalize: false}};
export const Zoomed: Story = {args: {range: [ts[6000], ts[7200]]}};
