import TimeSeriesOverview from '@/components/TimeSeriesOverview';

import type {Meta, StoryObj} from '@storybook/react-vite';

const ts = Array.from({length: 2000}, (_, i) => i * 60_000);
const values = ts.map(
  (_, i) => 60 + 6 * Math.sin(i / 60) + (i > 1300 && i < 1380 ? 12 : 0)
);

const meta: Meta<typeof TimeSeriesOverview> = {
  title: 'EditorTimeSeries/TimeSeriesOverview',
  component: TimeSeriesOverview,
  args: {
    ts,
    values,
    bounds: [0, ts[ts.length - 1]],
    range: [ts[600], ts[1500]],
    bands: [
      {start_ms: ts[1300], end_ms: ts[1380], color: '#e5484d'},
      {start_ms: ts[800], end_ms: ts[900], color: '#6e56cf'},
    ],
    label: 'Whole series',
  },
  decorators: [
    Story => (
      <div style={{width: 720}}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof TimeSeriesOverview>;

export const Default: Story = {};
export const WholeRange: Story = {args: {range: null}};
