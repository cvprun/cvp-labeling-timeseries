import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import TimeSeriesChannelPanel from '@/components/TimeSeriesChannelPanel';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({t: (key: string) => key}),
}));

describe('TimeSeriesChannelPanel', () => {
  it('toggles channels and shows cursor values and facts', async () => {
    const onToggle = vi.fn();
    render(
      <TimeSeriesChannelPanel
        channels={[
          {name: 'temp', role: 'target', dtype: 'f64', unit: '°C'},
          {name: 'pressure', role: 'covariate_past', dtype: 'f64'},
        ]}
        hidden={{pressure: true}}
        cursorValues={{temp: '61.8'}}
        facts={[{label: 'Rows', value: '10,080'}]}
        onToggle={onToggle}
      />
    );
    const temp = screen.getByRole('checkbox', {name: /temp/});
    expect(temp).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('checkbox', {name: /pressure/})).toHaveAttribute(
      'aria-checked',
      'false'
    );
    expect(screen.getByText('61.8')).toBeInTheDocument();
    expect(screen.getByText('annotate.ts.role.covariate_past')).toBeInTheDocument();
    expect(screen.getByText('10,080')).toBeInTheDocument();
    await userEvent.click(temp);
    expect(onToggle).toHaveBeenCalledWith('temp');
  });
});
