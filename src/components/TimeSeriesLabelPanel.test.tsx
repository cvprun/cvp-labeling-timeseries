import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import TimeSeriesLabelPanel from '@/components/TimeSeriesLabelPanel';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({
    t: (key: string, o?: {count?: number}) => (o?.count ? `${key}:${o.count}` : key),
  }),
}));

const classes = [
  {id: 'a', name: 'anomaly', color: '#e5484d', hotkey: '1'},
  {id: 'd', name: 'downtime', color: '#6e56cf'},
];
const label = {
  id: 'l',
  classId: 'a',
  geometry: {start_ms: 1000, end_ms: 4000},
  isLocked: false,
  isHidden: false,
};

describe('TimeSeriesLabelPanel', () => {
  it('picks the drawing class and counts labels', async () => {
    const onActiveClassChange = vi.fn();
    render(
      <TimeSeriesLabelPanel
        classes={classes}
        labels={[label]}
        activeClassId="a"
        onActiveClassChange={onActiveClassChange}
      />
    );
    expect(screen.getByRole('radio', {name: /anomaly/})).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await userEvent.click(screen.getByRole('radio', {name: /downtime/}));
    expect(onActiveClassChange).toHaveBeenCalledWith('d');
  });

  it('edits the selected label scope and deletes it', async () => {
    const onChannelsChange = vi.fn();
    const onDelete = vi.fn();
    render(
      <TimeSeriesLabelPanel
        classes={classes}
        selected={label}
        channels={['temp', 'vib']}
        formatTime={ms => `t${ms}`}
        formatSpan={ms => `${ms}ms`}
        onChannelsChange={onChannelsChange}
        onDelete={onDelete}
      />
    );
    expect(screen.getByText('t1000')).toBeInTheDocument();
    expect(screen.getByText('3000ms')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', {name: 'vib'}));
    expect(onChannelsChange).toHaveBeenCalledWith(['temp']);
    await userEvent.click(
      screen.getByRole('button', {name: /annotate.ts.deleteLabel/})
    );
    expect(onDelete).toHaveBeenCalled();
  });

  it('opens class creation when there are no classes', async () => {
    const onOpenClasses = vi.fn();
    render(<TimeSeriesLabelPanel onOpenClasses={onOpenClasses} />);
    await userEvent.click(
      screen.getByRole('button', {name: 'annotate.ts.createClasses'})
    );
    expect(onOpenClasses).toHaveBeenCalledOnce();
  });
});

describe('TimeSeriesLabelPanel list', () => {
  const labels = [
    {
      id: 'g',
      classId: 'a',
      geometry: {start_ms: 0, end_ms: 10},
      isLocked: false,
      isHidden: false,
    },
    {
      id: 'c',
      classId: 'a',
      geometry: {start_ms: 20, end_ms: 30, channels: ['vib']},
      isLocked: false,
      isHidden: false,
    },
    {
      id: 'e',
      classId: 'd',
      geometry: {start_ms: 40, end_ms: 40, kind: 'event' as const},
      isLocked: false,
      isHidden: false,
    },
  ];

  it('filters by scope and focuses a label', async () => {
    const onFocusLabel = vi.fn();
    const onListFilterChange = vi.fn();
    const {rerender} = render(
      <TimeSeriesLabelPanel
        classes={classes}
        labels={labels}
        onFocusLabel={onFocusLabel}
        onListFilterChange={onListFilterChange}
      />
    );
    const list = screen.getByRole('region', {name: 'annotate.ts.labels'});
    expect(list.querySelectorAll('li')).toHaveLength(3);
    await userEvent.click(
      screen.getByRole('radio', {name: /annotate.ts.filter.channel/})
    );
    expect(onListFilterChange).toHaveBeenCalledWith('channel');
    rerender(
      <TimeSeriesLabelPanel
        classes={classes}
        labels={labels}
        listFilter="channel"
        onFocusLabel={onFocusLabel}
      />
    );
    const items = screen
      .getByRole('region', {name: 'annotate.ts.labels'})
      .querySelectorAll('li');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('vib');
    await userEvent.click(items[0].querySelector('button')!);
    expect(onFocusLabel).toHaveBeenCalledWith('c');
  });
});
