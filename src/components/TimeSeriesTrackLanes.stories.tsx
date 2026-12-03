import TimeSeriesTrackLanes from '@/components/TimeSeriesTrackLanes';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta: Meta<typeof TimeSeriesTrackLanes> = {
  title: 'EditorTimeSeries/TimeSeriesTrackLanes',
  component: TimeSeriesTrackLanes,
  args: {
    left: 52,
    width: 760,
    range: [0, 1000],
    classes: [
      {id: 'a', name: 'anomaly', color: '#e5484d'},
      {id: 'd', name: 'downtime', color: '#6e56cf'},
      {id: 'm', name: 'maintenance', color: '#d97706'},
    ],
    labels: [
      {
        id: '1',
        classId: 'a',
        geometry: {start_ms: 440, end_ms: 520},
        isLocked: false,
        isHidden: false,
      },
      {
        id: '2',
        classId: 'd',
        geometry: {start_ms: 120, end_ms: 200},
        isLocked: false,
        isHidden: false,
      },
      {
        id: '3',
        classId: 'm',
        geometry: {start_ms: 700, end_ms: 700, kind: 'event'},
        isLocked: false,
        isHidden: false,
      },
    ],
    selectedIds: ['1'],
    cursorMs: 480,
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
type Story = StoryObj<typeof TimeSeriesTrackLanes>;

export const Default: Story = {};
