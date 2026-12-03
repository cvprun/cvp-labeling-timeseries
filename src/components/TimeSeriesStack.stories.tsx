import TimeSeriesStack from '@/components/TimeSeriesStack';

import type {Meta, StoryObj} from '@storybook/react-vite';

const N = 4000;
const ts = Float64Array.from({length: N}, (_, i) => Date.UTC(2026, 8, 3) + i * 60_000);
const wave = (f: (i: number) => number) =>
  Float64Array.from({length: N}, (_, i) => f(i));

const meta: Meta<typeof TimeSeriesStack> = {
  title: 'EditorTimeSeries/TimeSeriesStack',
  component: TimeSeriesStack,
  args: {
    ts,
    channels: [
      {
        name: 'temp_c',
        color: '#0070f3',
        unit: '°C',
        values: wave(i => 62 + 6 * Math.sin(i / 229)),
      },
      {
        name: 'vibration_rms',
        color: '#0f9d8a',
        unit: 'mm/s',
        values: wave(i => 2 + 0.4 * Math.sin(i / 40) + (i > 1500 && i < 1560 ? 2 : 0)),
      },
      {
        name: 'current_a',
        color: '#d97706',
        unit: 'A',
        values: wave(i => (Math.sin(i / 229) > -0.2 ? 19 : 14)),
      },
    ],
    range: [ts[0], ts[N - 1]],
    height: 460,
    timeZone: 'Asia/Seoul',
    formatTick: (ms: number) =>
      new Date(ms).toISOString().slice(5, 16).replace('T', ' '),
    classes: [
      {id: 'a', name: 'bearing shock', color: '#e5484d'},
      {id: 'd', name: 'downtime', color: '#6e56cf'},
    ],
    labels: [
      {
        id: '1',
        classId: 'a',
        geometry: {start_ms: ts[1500], end_ms: ts[1560], channels: ['vibration_rms']},
        isLocked: false,
        isHidden: false,
      },
      {
        id: '2',
        classId: 'd',
        geometry: {start_ms: ts[2600], end_ms: ts[3000]},
        isLocked: false,
        isHidden: false,
      },
    ],
  },
  decorators: [
    Story => (
      <div style={{width: 960, height: 460}}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof TimeSeriesStack>;

export const Default: Story = {};
