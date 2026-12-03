import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import TimeSeriesMiniChart from '@/components/TimeSeriesMiniChart';

describe('TimeSeriesMiniChart', () => {
  it('draws one path per series', () => {
    const {container} = render(
      <TimeSeriesMiniChart
        ariaLabel="preview"
        series={[
          {ts: [0, 1, 2], values: [1, 3, 2], color: '#0070f3'},
          {ts: [0, 1, 2], values: [5, NaN, 4], color: '#171717'},
        ]}
      />
    );
    expect(screen.getByRole('img', {name: 'preview'})).toBeInTheDocument();
    const paths = container.querySelectorAll('path');
    expect(paths).toHaveLength(2);
    // The NaN gap breaks the second line into two moves.
    expect(paths[1].getAttribute('d')?.match(/M/g)).toHaveLength(2);
  });

  it('renders nothing for empty input', () => {
    const {container} = render(<TimeSeriesMiniChart />);
    expect(container.querySelectorAll('path')).toHaveLength(0);
  });
});
