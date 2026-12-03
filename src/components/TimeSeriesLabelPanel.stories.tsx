import TimeSeriesLabelPanel from '@/components/TimeSeriesLabelPanel';

import type {Meta, StoryObj} from '@storybook/react-vite';
import {fn} from 'storybook/test';

const classes = [
  {id: 'a', name: 'anomaly', color: '#e5484d', hotkey: '1'},
  {id: 'd', name: 'downtime', color: '#6e56cf', hotkey: '2'},
  {id: 'm', name: 'maintenance', color: '#d97706', hotkey: '3'},
];
const selected = {
  id: 'l',
  classId: 'a',
  geometry: {
    start_ms: Date.UTC(2026, 8, 5, 0, 50),
    end_ms: Date.UTC(2026, 8, 5, 10, 21),
  },
  isLocked: false,
  isHidden: false,
};

const meta: Meta<typeof TimeSeriesLabelPanel> = {
  title: 'EditorTimeSeries/TimeSeriesLabelPanel',
  component: TimeSeriesLabelPanel,
  args: {
    classes,
    labels: [selected],
    activeClassId: 'a',
    channels: ['temp_c', 'vibration_rms', 'current_a'],
    formatTime: (ms: number) =>
      new Date(ms).toISOString().slice(5, 16).replace('T', ' '),
    formatSpan: (ms: number) => `${Math.round(ms / 60_000)} min`,
  },
  decorators: [
    Story => (
      <div style={{width: 288}}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof TimeSeriesLabelPanel>;

export const Classes: Story = {};
export const Selected: Story = {args: {selected, selectedCount: 1}};
export const NoClasses: Story = {args: {classes: [], onOpenClasses: fn()}};
