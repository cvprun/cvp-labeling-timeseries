import TimeSeriesViewModeToggle from '@/components/TimeSeriesViewModeToggle';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta: Meta<typeof TimeSeriesViewModeToggle> = {
  title: 'EditorTimeSeries/TimeSeriesViewModeToggle',
  component: TimeSeriesViewModeToggle,
};

export default meta;
type Story = StoryObj<typeof TimeSeriesViewModeToggle>;

export const Overlay: Story = {args: {value: 'overlay'}};
export const Stack: Story = {args: {value: 'stack'}};
