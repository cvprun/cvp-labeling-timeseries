import TimeSeriesWindowGrid from '@/components/TimeSeriesWindowGrid';

import type {Meta, StoryObj} from '@storybook/react-vite';

const N = 7 * 24 * 60;
const ts = Float64Array.from({length: N}, (_, i) => Date.UTC(2026, 8, 1) + i * 60_000);
const temp = Float64Array.from(
  {length: N},
  (_, i) => 62 + 6 * Math.sin(i / 229) + (i > 6300 && i < 6600 ? 12 : 0)
);
const vib = Float64Array.from({length: N}, (_, i) => 2 + 0.4 * Math.sin(i / 40));
const W = 6 * 3_600_000;
const classOf = [
  'n',
  'n',
  'n',
  'n',
  'n',
  'n',
  'm',
  'm',
  'n',
  'n',
  null,
  'd',
  'd',
  null,
  'n',
  'n',
  null,
  'a',
  'a',
  null,
];

const meta: Meta<typeof TimeSeriesWindowGrid> = {
  title: 'EditorTimeSeries/TimeSeriesWindowGrid',
  component: TimeSeriesWindowGrid,
  args: {
    ts,
    channels: [
      {name: 'temp_c', color: '#0070f3', values: temp},
      {name: 'vibration_rms', color: '#0f9d8a', values: vib},
    ],
    windows: classOf.map((c, i) => ({
      index: i,
      start_ms: ts[0] + i * W,
      end_ms: ts[0] + (i + 1) * W,
      classId: c,
      ...(i === 19 ? {prob: 0.48} : {}),
    })),
    classes: [
      {id: 'n', name: 'normal', color: '#1f9d55'},
      {id: 'a', name: 'anomaly', color: '#e5484d'},
      {id: 'd', name: 'downtime', color: '#6e56cf'},
      {id: 'm', name: 'maintenance', color: '#d97706'},
    ],
    selectedIndex: 18,
    formatWindow: (a: number) =>
      new Date(a).toISOString().slice(5, 13).replace('T', ' ') + 'h',
  },
  decorators: [
    Story => (
      <div style={{width: 980, height: 560, display: 'flex'}}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof TimeSeriesWindowGrid>;

export const Default: Story = {};
