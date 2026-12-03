import TimeSeriesTable from '@/components/TimeSeriesTable';

import type {Meta, StoryObj} from '@storybook/react-vite';

const N = 10_080;
const ts = Float64Array.from({length: N}, (_, i) => Date.UTC(2026, 8, 3) + i * 60_000);
const wave = (f: (i: number) => number) =>
  Float64Array.from({length: N}, (_, i) => f(i));

const fmt = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  dateStyle: 'short',
  timeStyle: 'medium',
});

const meta: Meta<typeof TimeSeriesTable> = {
  title: 'EditorTimeSeries/TimeSeriesTable',
  component: TimeSeriesTable,
  args: {
    ts,
    columns: [
      {
        name: 'temp_c',
        color: '#0070f3',
        unit: '°C',
        values: wave(i => (i % 97 === 0 ? NaN : 62 + 6 * Math.sin(i / 229))),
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
      {
        name: 'state',
        values: Array.from({length: N}, (_, i) =>
          i % 500 === 0 ? null : Math.sin(i / 229) > -0.2 ? 'run' : 'idle'
        ),
      },
    ],
    range: [ts[1400], ts[1700]],
    cursorMs: ts[1510],
    formatTime: (ms: number) => fmt.format(ms),
    classes: [
      {id: 'a', name: 'bearing shock', color: '#e5484d'},
      {id: 'd', name: 'downtime', color: '#6e56cf'},
      {id: 'w', name: 'warm-up', color: '#d97706'},
    ],
    labels: [
      {
        id: '1',
        classId: 'a',
        geometry: {start_ms: ts[1500], end_ms: ts[1560]},
        isLocked: false,
        isHidden: false,
      },
      {
        id: '2',
        classId: 'd',
        geometry: {start_ms: ts[1520], end_ms: ts[1600]},
        isLocked: false,
        isHidden: false,
      },
      {
        id: '3',
        classId: 'w',
        geometry: {start_ms: ts[1530], end_ms: ts[1540]},
        isLocked: false,
        isHidden: false,
      },
    ],
  },
  decorators: [
    Story => (
      <div className="h-[480px] border">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof TimeSeriesTable>;

export const WholeSeries: Story = {args: {range: null, cursorMs: null}};

export const NarrowRange: Story = {};

export const EmptyRange: Story = {args: {range: [ts[10] + 1000, ts[10] + 2000]}};

export const Dark: Story = {
  decorators: [
    Story => (
      <div className="dark h-full bg-background text-foreground">
        <Story />
      </div>
    ),
  ],
};
