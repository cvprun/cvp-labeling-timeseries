import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import TimeSeriesOverlay from '@/components/TimeSeriesOverlay';
import type {TsLabel} from '@/store/timeseries-editor';

// jsdom has no layout: the overlay box sits at x = 0, so clientX is the offset.
const base = {width: 1000, height: 200, range: [0, 1000] as [number, number]};
const label: TsLabel = {
  id: 'a',
  classId: 'c',
  geometry: {start_ms: 200, end_ms: 400},
  isLocked: false,
  isHidden: false,
};
const classes = [{id: 'c', name: 'anomaly', color: '#e5484d'}];

function drag(el: HTMLElement, from: number, to: number) {
  fireEvent.pointerDown(el, {button: 0, clientX: from, pointerId: 1});
  fireEvent.pointerMove(el, {clientX: to, pointerId: 1});
  fireEvent.pointerUp(el, {clientX: to, pointerId: 1});
}

describe('TimeSeriesOverlay', () => {
  it('draws a range with the range tool', () => {
    const onCreate = vi.fn();
    render(
      <TimeSeriesOverlay {...base} tool="range" onCreate={onCreate} channel="temp" />
    );
    drag(screen.getByTestId('ts-overlay'), 600, 700);
    expect(onCreate).toHaveBeenCalledWith(
      {start_ms: 600, end_ms: 700, kind: 'range'},
      'temp'
    );
  });

  it('places an event on click', () => {
    const onCreate = vi.fn();
    render(<TimeSeriesOverlay {...base} tool="event" onCreate={onCreate} />);
    drag(screen.getByTestId('ts-overlay'), 350, 350);
    expect(onCreate).toHaveBeenCalledWith(
      {start_ms: 350, end_ms: 350, kind: 'event'},
      undefined
    );
  });

  it('selects, moves and resizes a label', () => {
    const onSelect = vi.fn();
    const onChange = vi.fn();
    const {rerender} = render(
      <TimeSeriesOverlay
        {...base}
        labels={[label]}
        classes={classes}
        onSelect={onSelect}
        onChange={onChange}
      />
    );
    const el = screen.getByTestId('ts-overlay');
    drag(el, 300, 350);
    expect(onSelect).toHaveBeenCalledWith('a', 'replace');
    expect(onChange).toHaveBeenLastCalledWith('a', {start_ms: 250, end_ms: 450});
    rerender(
      <TimeSeriesOverlay
        {...base}
        labels={[label]}
        classes={classes}
        onSelect={onSelect}
        onChange={onChange}
      />
    );
    drag(el, 400, 480);
    expect(onChange).toHaveBeenLastCalledWith('a', {start_ms: 200, end_ms: 480});
  });

  it('clears the selection on empty space and never edits in read-only mode', () => {
    const onSelect = vi.fn();
    const onChange = vi.fn();
    render(
      <TimeSeriesOverlay
        {...base}
        labels={[label]}
        readOnly
        onSelect={onSelect}
        onChange={onChange}
      />
    );
    const el = screen.getByTestId('ts-overlay');
    drag(el, 900, 950);
    expect(onSelect).toHaveBeenCalledWith(null, 'replace');
    drag(el, 300, 350);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('zooms to a dragged range and resets on double click', () => {
    const onZoomRange = vi.fn();
    const onResetView = vi.fn();
    render(
      <TimeSeriesOverlay
        {...base}
        tool="time-zoom"
        onZoomRange={onZoomRange}
        onResetView={onResetView}
      />
    );
    const el = screen.getByTestId('ts-overlay');
    drag(el, 700, 100);
    expect(onZoomRange).toHaveBeenCalledWith(100, 700);
    fireEvent.doubleClick(el);
    expect(onResetView).toHaveBeenCalled();
  });

  it('reports the cursor and draws bands and events', () => {
    const onCursor = vi.fn();
    render(
      <TimeSeriesOverlay
        {...base}
        labels={[label, {...label, id: 'e', geometry: {start_ms: 800, end_ms: 800}}]}
        classes={classes}
        cursorMs={123}
        cursorLabel="9/1 00:00"
        onCursor={onCursor}
      />
    );
    fireEvent.pointerMove(screen.getByTestId('ts-overlay'), {clientX: 250});
    expect(onCursor).toHaveBeenCalledWith(250);
    expect(screen.getAllByTestId('ts-band')).toHaveLength(1);
    expect(screen.getAllByTestId('ts-event')).toHaveLength(1);
    expect(screen.getByText('9/1 00:00')).toBeInTheDocument();
  });
});
