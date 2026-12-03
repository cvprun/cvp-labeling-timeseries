import TimeSeriesOverlay from '@/components/TimeSeriesOverlay';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta: Meta<typeof TimeSeriesOverlay> = {
  title: 'EditorTimeSeries/TimeSeriesOverlay',
  component: TimeSeriesOverlay,
  args: {
    width: 640,
    height: 200,
    range: [0, 1000],
    classes: [
      {id: 'a', name: 'anomaly', color: '#e5484d'},
      {id: 'd', name: 'downtime', color: '#6e56cf'},
    ],
    labels: [
      {
        id: '1',
        classId: 'd',
        geometry: {start_ms: 120, end_ms: 260},
        isLocked: false,
        isHidden: false,
      },
      {
        id: '2',
        classId: 'a',
        geometry: {start_ms: 480, end_ms: 560},
        isLocked: false,
        isHidden: false,
      },
      {
        id: '3',
        classId: 'a',
        geometry: {start_ms: 700, end_ms: 700, kind: 'event'},
        isLocked: false,
        isHidden: false,
      },
    ],
    selectedIds: ['2'],
    cursorMs: 520,
    cursorLabel: '9/5 14:36',
  },
  decorators: [
    Story => (
      <div className="relative rounded border" style={{width: 640, height: 200}}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof TimeSeriesOverlay>;

export const Labels: Story = {};
export const DrawRange: Story = {args: {tool: 'range', selectedIds: []}};
export const ChannelLimited: Story = {
  args: {
    labels: [
      {
        id: '1',
        classId: 'a',
        geometry: {start_ms: 300, end_ms: 420, channels: ['vibration_rms']},
        isLocked: false,
        isHidden: false,
      },
    ],
  },
};
