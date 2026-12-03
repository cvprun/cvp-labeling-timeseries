import TimeSeriesChannelPanel from '@/components/TimeSeriesChannelPanel';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta: Meta<typeof TimeSeriesChannelPanel> = {
  title: 'EditorTimeSeries/TimeSeriesChannelPanel',
  component: TimeSeriesChannelPanel,
  args: {
    channels: [
      {name: 'temp_c', role: 'target', dtype: 'f64', unit: '°C'},
      {name: 'vibration_rms', role: 'target', dtype: 'f64', unit: 'mm/s'},
      {name: 'current_a', role: 'target', dtype: 'f64', unit: 'A'},
      {name: 'pressure_bar', role: 'covariate_past', dtype: 'f64', unit: 'bar'},
    ],
    colors: {
      temp_c: '#0070f3',
      vibration_rms: '#0f9d8a',
      current_a: '#d97706',
      pressure_bar: '#7928ca',
    },
    hidden: {pressure_bar: true},
    cursorValues: {
      temp_c: '74.8',
      vibration_rms: '4.91',
      current_a: '19.2',
      pressure_bar: '5.1',
    },
    facts: [
      {label: 'Interval', value: '1m'},
      {label: 'Rows', value: '10,080'},
      {label: 'Span', value: '7d'},
    ],
  },
  decorators: [
    Story => (
      <div style={{width: 224}}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof TimeSeriesChannelPanel>;

export const Default: Story = {};
