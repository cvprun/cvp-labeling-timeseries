import TimeSeriesToolbar from '@/components/TimeSeriesToolbar';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta: Meta<typeof TimeSeriesToolbar> = {
  title: 'EditorTimeSeries/TimeSeriesToolbar',
  component: TimeSeriesToolbar,
  args: {
    tool: 'range',
    rangeLabel: '2026-09-04 08:00 – 2026-09-07 23:50',
    position: '3 / 4',
    hasPrevious: true,
    hasNext: true,
    canUndo: true,
  },
};

export default meta;
type Story = StoryObj<typeof TimeSeriesToolbar>;

export const Clean: Story = {};
export const Dirty: Story = {args: {saveState: 'dirty'}};
export const Stack: Story = {args: {viewMode: 'stack'}};
