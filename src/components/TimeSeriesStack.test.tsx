import type {ReactNode} from 'react';

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import TimeSeriesStack from '@/components/TimeSeriesStack';

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({t: (key: string) => key}),
}));
// Rows render their overlay into a fixed 800 × 100 plot area.
vi.mock('@/components/TimeSeriesPlot', () => ({
  default: function FakePlot({
    ariaLabel,
    children,
  }: {
    ariaLabel?: string;
    children?:
      | ReactNode
      | ((a: {left: number; top: number; width: number; height: number}) => ReactNode);
  }) {
    return (
      <div data-testid={`row-${ariaLabel}`}>
        {typeof children === 'function'
          ? children({left: 0, top: 0, width: 800, height: 100})
          : children}
      </div>
    );
  },
}));

const ts = Float64Array.from([0, 400, 800]);
const channels = [
  {name: 'temp', color: '#0070f3', values: Float64Array.from([1, 2, 3]), unit: '°C'},
  {name: 'vib', color: '#0f9d8a', values: Float64Array.from([4, 5, 6])},
];

function drag(el: HTMLElement, from: number, to: number) {
  fireEvent.pointerDown(el, {button: 0, clientX: from, pointerId: 1});
  fireEvent.pointerMove(el, {clientX: to, pointerId: 1});
  fireEvent.pointerUp(el, {clientX: to, pointerId: 1});
}

describe('TimeSeriesStack', () => {
  it('draws a row per channel with its unit and range', () => {
    render(
      <TimeSeriesStack
        ts={ts}
        channels={channels}
        range={[0, 800]}
        height={400}
        timeZone="UTC"
        formatTick={String}
      />
    );
    expect(screen.getByTestId('row-temp')).toBeInTheDocument();
    expect(screen.getByTestId('row-vib')).toBeInTheDocument();
    expect(screen.getByText('°C')).toBeInTheDocument();
    expect(screen.getByText('1 – 3')).toBeInTheDocument();
  });

  it('limits a range drawn in a row to that channel and a ruler range to none', () => {
    const onCreate = vi.fn();
    render(
      <TimeSeriesStack
        ts={ts}
        channels={channels}
        range={[0, 800]}
        height={400}
        timeZone="UTC"
        formatTick={String}
        tool="range"
        area={{left: 0, width: 800}}
        onCreate={onCreate}
      />
    );
    const overlays = screen.getAllByTestId('ts-overlay');
    // [ruler, temp row, vib row]
    drag(overlays[2], 100, 300);
    expect(onCreate).toHaveBeenLastCalledWith(
      {start_ms: 100, end_ms: 300, kind: 'range'},
      'vib'
    );
    drag(overlays[0], 100, 300);
    expect(onCreate).toHaveBeenLastCalledWith(
      {start_ms: 100, end_ms: 300, kind: 'range'},
      undefined
    );
  });

  it('dims labels limited to other channels in a row', () => {
    render(
      <TimeSeriesStack
        ts={ts}
        channels={channels}
        range={[0, 800]}
        height={400}
        timeZone="UTC"
        formatTick={String}
        classes={[{id: 'c', name: 'shock', color: '#e5484d'}]}
        labels={[
          {
            id: 'l',
            classId: 'c',
            geometry: {start_ms: 100, end_ms: 200, channels: ['vib']},
            isLocked: false,
            isHidden: false,
          },
        ]}
      />
    );
    const tempBand = screen
      .getByTestId('row-temp')
      .querySelector('[data-testid="ts-band"]');
    const vibBand = screen
      .getByTestId('row-vib')
      .querySelector('[data-testid="ts-band"]');
    expect(tempBand).toHaveAttribute('opacity', '0.25');
    expect(vibBand).toHaveAttribute('opacity', '1');
  });

  it('hides a channel from its row header', () => {
    const onHideChannel = vi.fn();
    render(
      <TimeSeriesStack
        ts={ts}
        channels={channels}
        range={[0, 800]}
        height={400}
        timeZone="UTC"
        formatTick={String}
        onHideChannel={onHideChannel}
      />
    );
    fireEvent.click(screen.getByRole('button', {name: 'annotate.ts.hideChannel temp'}));
    expect(onHideChannel).toHaveBeenCalledWith('temp');
  });
});
