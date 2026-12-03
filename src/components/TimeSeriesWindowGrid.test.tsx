import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import TimeSeriesWindowGrid from '@/components/TimeSeriesWindowGrid';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({
    t: (key: string, o?: {prob?: number}) =>
      o?.prob !== undefined ? `${key}:${o.prob}` : key,
  }),
}));

const ts = Float64Array.from({length: 100}, (_, i) => i * 10);
const channels = [
  {name: 'v', color: '#000', values: Float64Array.from({length: 100}, (_, i) => i)},
];
const windows = Array.from({length: 45}, (_, i) => ({
  index: i,
  start_ms: i * 10,
  end_ms: i * 10 + 10,
  classId: i === 0 ? 'a' : null,
  ...(i === 1 ? {prob: 0.42} : {}),
}));

describe('TimeSeriesWindowGrid', () => {
  it('shows a page of cards with class chips and confidence', async () => {
    const onSelect = vi.fn();
    render(
      <TimeSeriesWindowGrid
        ts={ts}
        channels={channels}
        windows={windows}
        classes={[{id: 'a', name: 'normal', color: '#1f9d55'}]}
        selectedIndex={0}
        onSelect={onSelect}
      />
    );
    const cards = screen.getAllByRole('button', {pressed: false});
    expect(screen.getByRole('button', {pressed: true})).toHaveTextContent('normal');
    expect(cards.length + 1).toBe(40);
    expect(screen.getByText('annotate.ts.windows.prob:42')).toBeInTheDocument();
    await userEvent.click(cards[0]);
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it('pages through windows', async () => {
    const onPageChange = vi.fn();
    const {rerender} = render(
      <TimeSeriesWindowGrid ts={ts} windows={windows} onPageChange={onPageChange} />
    );
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', {name: 'annotate.ts.windows.nextPage'})
    );
    expect(onPageChange).toHaveBeenCalledWith(1);
    rerender(<TimeSeriesWindowGrid ts={ts} windows={windows} page={1} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
  });

  it('says when nothing matches', () => {
    render(<TimeSeriesWindowGrid ts={ts} />);
    expect(screen.getByText('annotate.ts.windows.empty')).toBeInTheDocument();
  });
});
