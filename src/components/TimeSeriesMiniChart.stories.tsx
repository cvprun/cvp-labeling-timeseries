import TimeSeriesMiniChart from '@/components/TimeSeriesMiniChart';

import type {Meta, StoryObj} from '@storybook/react-vite';

const N = 600;
const ts = Array.from({length: N}, (_, i) => i * 60_000);
const temp = ts.map(
  (_, i) => 62 + 6 * Math.sin((2 * Math.PI * i) / 86) + (i > 380 && i < 410 ? 12 : 0)
);
const vib = ts.map(
  (_, i) => 2 + 0.4 * Math.sin(i / 7) + (i > 390 && i < 405 ? 2.5 : 0)
);

const meta: Meta<typeof TimeSeriesMiniChart> = {
  title: 'EditorTimeSeries/TimeSeriesMiniChart',
  component: TimeSeriesMiniChart,
  args: {
    height: 80,
    series: [
      {ts, values: temp, color: '#0070f3'},
      {ts, values: vib, color: '#171717'},
    ],
  },
  decorators: [
    Story => (
      <div style={{width: 360}}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof TimeSeriesMiniChart>;

export const Normalized: Story = {};
export const SharedAxis: Story = {args: {normalize: false}};
export const Empty: Story = {args: {series: []}};
