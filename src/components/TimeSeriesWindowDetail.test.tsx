import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import TimeSeriesWindowDetail from '@/components/TimeSeriesWindowDetail';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({t: (key: string) => key}),
}));

const ts = Float64Array.from([0, 10, 20, 30]);
const channels = [
  {name: 'temp', color: '#000', values: Float64Array.from([1, 3, 5, 100])},
];
const classes = [
  {id: 'n', name: 'normal', color: '#1f9d55', hotkey: '1'},
  {id: 'a', name: 'anomaly', color: '#e5484d'},
];

describe('TimeSeriesWindowDetail', () => {
  it('shows window stats and assigns a class', async () => {
    const onAssign = vi.fn();
    render(
      <TimeSeriesWindowDetail
        ts={ts}
        channels={channels}
        window={{start_ms: 0, end_ms: 20, classId: 'n'}}
        title="9/1 00–06"
        classes={classes}
        onAssign={onAssign}
      />
    );
    expect(screen.getByText('3 · annotate.ts.windows.max 5')).toBeInTheDocument();
    expect(screen.getByRole('radio', {name: /normal/})).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await userEvent.click(screen.getByRole('radio', {name: /anomaly/}));
    expect(onAssign).toHaveBeenCalledWith('a');
    // Clicking the current class clears it.
    await userEvent.click(screen.getByRole('radio', {name: /normal/}));
    expect(onAssign).toHaveBeenLastCalledWith(null);
  });

  it('asks for a window when none is selected', () => {
    render(<TimeSeriesWindowDetail ts={ts} />);
    expect(screen.getByText('annotate.ts.windows.pick')).toBeInTheDocument();
  });
});
