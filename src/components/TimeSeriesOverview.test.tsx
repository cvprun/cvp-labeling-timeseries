import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import TimeSeriesOverview from '@/components/TimeSeriesOverview';

// jsdom rects are 0 wide; give the slider a 1000 px box so 1 px = 1 ms.
function mockRect() {
  vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 1000,
    height: 40,
    right: 1000,
    bottom: 40,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
}

describe('TimeSeriesOverview', () => {
  const ts = Array.from({length: 100}, (_, i) => i * 10);
  const values = ts.map(v => Math.sin(v / 50));

  it('moves the brush by dragging it', () => {
    mockRect();
    const onRangeChange = vi.fn();
    render(
      <TimeSeriesOverview
        ts={ts}
        values={values}
        bounds={[0, 1000]}
        range={[200, 400]}
        label="overview"
        onRangeChange={onRangeChange}
      />
    );
    const slider = screen.getByRole('slider', {name: 'overview'});
    fireEvent.pointerDown(slider, {clientX: 300, pointerId: 1});
    fireEvent.pointerMove(slider, {clientX: 350, pointerId: 1});
    expect(onRangeChange).toHaveBeenLastCalledWith(250, 450);
  });

  it('resizes from an edge and jumps on outside clicks', () => {
    mockRect();
    const onRangeChange = vi.fn();
    render(
      <TimeSeriesOverview
        bounds={[0, 1000]}
        range={[200, 400]}
        label="o"
        onRangeChange={onRangeChange}
      />
    );
    const slider = screen.getByRole('slider');
    fireEvent.pointerDown(slider, {clientX: 400, pointerId: 1});
    fireEvent.pointerMove(slider, {clientX: 500, pointerId: 1});
    expect(onRangeChange).toHaveBeenLastCalledWith(200, 500);
    fireEvent.pointerUp(slider);
    fireEvent.pointerDown(slider, {clientX: 800, pointerId: 1});
    expect(onRangeChange).toHaveBeenLastCalledWith(700, 900);
  });

  it('renders nothing without bounds', () => {
    const {container} = render(<TimeSeriesOverview />);
    expect(container).toBeEmptyDOMElement();
  });
});
