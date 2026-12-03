import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import TimeSeriesViewModeToggle from '@/components/TimeSeriesViewModeToggle';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({t: (key: string) => key}),
}));

describe('TimeSeriesViewModeToggle', () => {
  it('switches between overlay and stack', async () => {
    const onChange = vi.fn();
    render(<TimeSeriesViewModeToggle value="overlay" onChange={onChange} />);
    expect(
      screen.getByRole('radio', {name: 'annotate.ts.view.overlay'})
    ).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', {name: 'annotate.ts.view.stack'}));
    expect(onChange).toHaveBeenCalledWith('stack');
  });

  it('offers the table view', async () => {
    const onChange = vi.fn();
    render(<TimeSeriesViewModeToggle value="table" onChange={onChange} />);
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', {name: 'annotate.ts.view.table'})).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await userEvent.click(
      screen.getByRole('radio', {name: 'annotate.ts.view.overlay'})
    );
    expect(onChange).toHaveBeenCalledWith('overlay');
  });
});
