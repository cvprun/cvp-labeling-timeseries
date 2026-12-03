import TimeSeriesWindowDetail from '@/components/TimeSeriesWindowDetail';

import type {Meta, StoryObj} from '@storybook/react-vite';

const N = 360;
const ts = Float64Array.from({length: N}, (_, i) => Date.UTC(2026, 8, 5) + i * 60_000);

const meta: Meta<typeof TimeSeriesWindowDetail> = {
  title: 'EditorTimeSeries/TimeSeriesWindowDetail',
  component: TimeSeriesWindowDetail,
  args: {
    ts,
    channels: [
      {
        name: 'temp_c',
        color: '#0070f3',
        values: Float64Array.from({length: N}, (_, i) => 62 + 10 * Math.sin(i / 40)),
      },
      {
        name: 'vibration_rms',
        color: '#0f9d8a',
        values: Float64Array.from({length: N}, (_, i) => 2 + Math.sin(i / 9)),
      },
      {
        name: 'current_a',
        color: '#d97706',
        values: Float64Array.from({length: N}, () => 18.4),
      },
    ],
    window: {start_ms: ts[0], end_ms: ts[N - 1], classId: 'a'},
    title: '9/5 06:00 – 12:00',
    position: 'Window 19 / 28',
    classes: [
      {id: 'n', name: 'normal', color: '#1f9d55', hotkey: '1'},
      {id: 'a', name: 'anomaly', color: '#e5484d', hotkey: '2'},
      {id: 'd', name: 'downtime', color: '#6e56cf', hotkey: '3'},
    ],
  },
  decorators: [
    Story => (
      <div style={{width: 320}}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof TimeSeriesWindowDetail>;

export const Default: Story = {};
export const Empty: Story = {args: {window: null}};
