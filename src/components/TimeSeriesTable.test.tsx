import {fireEvent, render, screen} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import TimeSeriesTable, {type TimeSeriesTableProps} from '@/components/TimeSeriesTable';
import {stubVirtualLayout} from '@/lib/virtual-layout.testing';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({t: (key: string) => key}),
}));

const ts = Float64Array.from({length: 1000}, (_, i) => i * 1000);

function label(id: string, classId: string, start_ms: number, end_ms: number) {
  return {id, classId, geometry: {start_ms, end_ms}, isLocked: false, isHidden: false};
}

function setup(props: Partial<TimeSeriesTableProps> = {}) {
  const all: TimeSeriesTableProps = {
    ts,
    columns: [
      {
        name: 'temp',
        unit: '°C',
        values: Float64Array.from(ts, (_, i) => (i === 12 ? NaN : i / 10)),
      },
      {name: 'state', values: Array.from(ts, (_, i) => (i % 2 ? 'on' : null))},
    ],
    range: [10_000, 20_000],
    labels: [
      label('a', 'c1', 11_000, 13_000),
      label('b', 'c2', 12_000, 12_000),
      label('c', 'c3', 0, 50_000),
    ],
    classes: [
      {id: 'c1', name: 'one', color: '#ff0000'},
      {id: 'c2', name: 'two', color: '#00ff00'},
      {id: 'c3', name: 'three', color: '#0000ff'},
    ],
    cursorMs: null,
    formatTime: ms => `T${ms / 1000}`,
    ...props,
  };
  const view = render(<TimeSeriesTable {...all} />);
  return {...view, props: all};
}

function row(i: number) {
  const el = document.querySelector(`tr[data-row="${i}"]`);
  if (!el) throw new Error(`row ${i} not rendered`);
  return el as HTMLElement;
}

describe('TimeSeriesTable', () => {
  let scrollTo: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    stubVirtualLayout();
    scrollTo = vi.fn();
    Element.prototype.scrollTo =
      scrollTo as unknown as typeof Element.prototype.scrollTo;
  });
  afterEach(() => vi.restoreAllMocks());

  it('renders only the rows inside the range', () => {
    setup();
    expect(document.querySelectorAll('tbody tr')).toHaveLength(11);
    expect(document.querySelector('tr[data-row="9"]')).toBeNull();
    expect(document.querySelector('tr[data-row="21"]')).toBeNull();
  });

  it('shows the formatted time with the ISO instant', () => {
    setup();
    const time = row(10).querySelector('time');
    expect(time?.textContent).toBe('T10');
    expect(time?.getAttribute('dateTime')).toBe('1970-01-01T00:00:10.000Z');
  });

  it('shows units in headers and dashes for missing values', () => {
    setup();
    expect(screen.getByText('(°C)')).toBeInTheDocument();
    const cells = row(12).querySelectorAll('td');
    expect(cells[1].textContent).toBe('—');
    expect(cells[2].textContent).toBe('—');
    expect(row(11).querySelectorAll('td')[2].textContent).toBe('on');
  });

  it('shows covering labels as class chips with an overflow count', () => {
    setup();
    const chips = row(12).querySelectorAll('[data-label-chip]');
    expect([...chips].map(c => c.textContent)).toEqual(['three', 'one']);
    expect((chips[0] as HTMLElement).style.backgroundColor).toBe('rgb(0, 0, 255)');
    expect(row(12).textContent).toContain('+1');
    expect(row(14).querySelectorAll('[data-label-chip]')).toHaveLength(1);
  });

  it('shows a notice for an empty range', () => {
    setup({range: [10_100, 10_900]});
    expect(screen.getByText('annotate.ts.table.empty')).toBeInTheDocument();
  });

  it('moves the cursor on row click', () => {
    const onCursor = vi.fn();
    setup({onCursor});
    fireEvent.pointerDown(row(15), {button: 0});
    expect(onCursor).toHaveBeenCalledWith(15_000);
  });

  it('scrolls to a cursor set outside the table', () => {
    const {rerender, props} = setup({range: null});
    scrollTo.mockClear();
    rerender(<TimeSeriesTable {...props} cursorMs={800_000} />);
    expect(scrollTo).toHaveBeenCalled();
  });

  it('highlights the row nearest to the cursor', () => {
    setup({cursorMs: 15_400});
    expect(row(15).getAttribute('aria-current')).toBe('true');
    expect(row(16).getAttribute('aria-current')).toBeNull();
  });

  it('does not scroll for a cursor set by a click in the table', () => {
    const onCursor = vi.fn();
    const {rerender, props} = setup({range: null, onCursor});
    // Row 30 is rendered (overscan) but outside the visible rows.
    fireEvent.pointerDown(row(30), {button: 0});
    scrollTo.mockClear();
    rerender(<TimeSeriesTable {...props} cursorMs={30_000} />);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  describe('selection', () => {
    function selectedRows() {
      return [...document.querySelectorAll('tr[aria-selected="true"]')].map(r =>
        Number(r.getAttribute('data-row'))
      );
    }

    it('extends from the cursor row with Shift+click', () => {
      const onSelectionChange = vi.fn();
      setup({cursorMs: 12_000, onSelectionChange});
      fireEvent.pointerDown(row(15), {button: 0, shiftKey: true});
      expect(selectedRows()).toEqual([12, 13, 14, 15]);
      expect(onSelectionChange).toHaveBeenLastCalledWith({
        rows: 4,
        geometry: {start_ms: 12_000, end_ms: 15_000},
      });
      expect(screen.getByRole('status')).toHaveTextContent(
        'annotate.ts.table.selection'
      );
    });

    it('selects by dragging and clears on a plain click', () => {
      setup();
      fireEvent.pointerDown(row(14), {button: 0});
      fireEvent.pointerEnter(row(12), {buttons: 1});
      expect(selectedRows()).toEqual([12, 13, 14]);
      fireEvent.pointerUp(window);
      fireEvent.pointerEnter(row(16), {buttons: 0});
      expect(selectedRows()).toEqual([12, 13, 14]);
      fireEvent.pointerDown(row(18), {button: 0});
      expect(selectedRows()).toEqual([]);
    });

    it('moves and extends with the arrow keys and clears with Escape', () => {
      const onCursor = vi.fn();
      const onSelectionChange = vi.fn();
      setup({cursorMs: 12_000, onCursor, onSelectionChange});
      const region = screen.getByRole('region');
      fireEvent.keyDown(region, {key: 'ArrowDown'});
      expect(onCursor).toHaveBeenLastCalledWith(13_000);
      fireEvent.keyDown(region, {key: 'ArrowDown', shiftKey: true});
      fireEvent.keyDown(region, {key: 'ArrowDown', shiftKey: true});
      expect(selectedRows()).toEqual([12, 13, 14]);
      const onWindowKey = vi.fn();
      window.addEventListener('keydown', onWindowKey);
      fireEvent.keyDown(region, {key: 'Escape'});
      window.removeEventListener('keydown', onWindowKey);
      expect(selectedRows()).toEqual([]);
      expect(onWindowKey).not.toHaveBeenCalled();
      expect(onSelectionChange).toHaveBeenLastCalledWith(null);
    });

    it('creates a range, or an event for one row, from the selection bar', () => {
      const onCreateLabel = vi.fn();
      setup({
        cursorMs: 12_000,
        onCreateLabel,
        activeClass: {name: 'one', color: '#f00'},
      });
      fireEvent.pointerDown(row(12), {button: 0, shiftKey: true});
      fireEvent.click(
        screen.getByRole('button', {name: /annotate.ts.table.createRange/})
      );
      expect(onCreateLabel).toHaveBeenCalledWith(
        expect.objectContaining({start_ms: 12_000, end_ms: 12_000, kind: 'event'})
      );
      expect(selectedRows()).toEqual([]);
    });

    it('drops the selection when the range moves', () => {
      const onSelectionChange = vi.fn();
      const {rerender, props} = setup({cursorMs: 12_000, onSelectionChange});
      fireEvent.pointerDown(row(14), {button: 0, shiftKey: true});
      expect(selectedRows()).toHaveLength(3);
      rerender(<TimeSeriesTable {...props} range={[11_000, 21_000]} />);
      expect(selectedRows()).toEqual([]);
      expect(onSelectionChange).toHaveBeenLastCalledWith(null);
    });
  });
});
