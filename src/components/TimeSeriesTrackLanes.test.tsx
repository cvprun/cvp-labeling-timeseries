import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import TimeSeriesTrackLanes from '@/components/TimeSeriesTrackLanes';

const classes = [
  {id: 'a', name: 'anomaly', color: '#e5484d'},
  {id: 'd', name: 'downtime', color: '#6e56cf'},
  {id: 'x', name: 'unused', color: '#000'},
];
const labels = [
  {
    id: '1',
    classId: 'a',
    geometry: {start_ms: 100, end_ms: 200},
    isLocked: false,
    isHidden: false,
  },
  {
    id: '2',
    classId: 'd',
    geometry: {start_ms: 300, end_ms: 300},
    isLocked: false,
    isHidden: false,
  },
];

describe('TimeSeriesTrackLanes', () => {
  it('draws a lane per used class and selects bars', async () => {
    const onSelect = vi.fn();
    render(
      <TimeSeriesTrackLanes
        left={50}
        width={1000}
        range={[0, 1000]}
        classes={classes}
        labels={labels}
        selectedIds={['1']}
        onSelect={onSelect}
      />
    );
    expect(screen.queryByText('unused')).not.toBeInTheDocument();
    const bar = screen.getByRole('button', {name: 'anomaly'});
    expect(bar).toHaveAttribute('x', '150');
    expect(bar).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', {name: 'downtime'}));
    expect(onSelect).toHaveBeenCalledWith('2', 'replace');
  });

  it('renders nothing without labels', () => {
    const {container} = render(
      <TimeSeriesTrackLanes left={0} width={100} range={[0, 1]} />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
