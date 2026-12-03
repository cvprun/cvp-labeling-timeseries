import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import TimeSeriesToolbar from '@/components/TimeSeriesToolbar';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({t: (key: string) => key}),
}));

describe('TimeSeriesToolbar', () => {
  it('picks tools and navigates samples', async () => {
    const onToolChange = vi.fn();
    const onNext = vi.fn();
    render(
      <TimeSeriesToolbar
        tool="select"
        position="3 / 4"
        hasNext
        onToolChange={onToolChange}
        onNext={onNext}
      />
    );
    await userEvent.click(
      screen.getByRole('radio', {name: 'annotate.tools.range (R)'})
    );
    expect(onToolChange).toHaveBeenCalledWith('range');
    expect(screen.getByText('3 / 4')).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'annotate.help.prevSample'})
    ).toBeDisabled();
    await userEvent.click(
      screen.getByRole('button', {name: 'annotate.help.nextSample'})
    );
    expect(onNext).toHaveBeenCalled();
  });

  it('shows the save state and enables save only when dirty', async () => {
    const onSave = vi.fn();
    const {rerender} = render(<TimeSeriesToolbar saveState="clean" onSave={onSave} />);
    expect(screen.getByRole('button', {name: /annotate.save/})).toBeDisabled();
    rerender(<TimeSeriesToolbar saveState="dirty" onSave={onSave} />);
    expect(screen.getByRole('status')).toHaveTextContent('annotate.unsavedChanges');
    await userEvent.click(screen.getByRole('button', {name: /annotate.save/}));
    expect(onSave).toHaveBeenCalled();
    rerender(<TimeSeriesToolbar saveState="conflict" />);
    expect(screen.getByRole('status')).toHaveTextContent('annotate.conflict.message');
  });
});
