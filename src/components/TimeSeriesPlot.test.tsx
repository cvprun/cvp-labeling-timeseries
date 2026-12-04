import {act, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import TimeSeriesPlot from '@/components/TimeSeriesPlot';

interface FakeOpts {
  series: Array<{scale?: string}>;
  scales: {x: {range: () => number[]}};
  axes: Array<{
    splits?: (u: unknown) => number[];
    values?: (u: unknown, splits: number[]) => string[];
  }>;
  hooks?: {ready?: Array<(u: unknown) => void>};
}

const instances = vi.hoisted(
  () => [] as Array<{opts: FakeOpts; data: unknown[]; destroyed: boolean}>
);

vi.mock('uplot', () => {
  class FakePlot {
    opts: FakeOpts;
    data: unknown[] = [];
    destroyed = false;
    bbox = {left: 104, top: 16, width: 800, height: 300};
    width = 600;
    over = document.createElement('div');
    cursor = {left: -1};
    constructor(opts: FakeOpts, data: unknown[]) {
      this.opts = opts;
      this.data = data;
      instances.push(this as never);
      queueMicrotask(() =>
        opts.hooks?.ready?.forEach((h: (u: unknown) => void) => h(this))
      );
    }
    setData(data: unknown[]) {
      this.data = data;
    }
    setSize() {}
    posToVal(left: number) {
      return left;
    }
    destroy() {
      this.destroyed = true;
    }
  }
  return {default: FakePlot};
});

describe('TimeSeriesPlot', () => {
  const ts = Float64Array.from({length: 100}, (_, i) => i * 1000);
  const values = Float64Array.from({length: 100}, (_, i) => Math.sin(i));

  it('builds one scale per channel when normalized and feeds bucketed data', async () => {
    render(
      <TimeSeriesPlot
        ts={ts}
        channels={[
          {name: 'a', color: '#000', values},
          {name: 'b', color: '#111', values},
        ]}
        range={[0, 99_000]}
        height={200}
        timeZone="UTC"
        formatTick={ms => String(ms)}
        ariaLabel="chart"
      >
        <span>overlay</span>
      </TimeSeriesPlot>
    );
    const plot = instances[instances.length - 1];
    expect(plot.opts.series.map(s => s.scale)).toEqual([undefined, 'y0', 'y1']);
    expect(plot.opts.scales.x.range()).toEqual([0, 99_000]);
    expect((plot.data[0] as Float64Array).length).toBe(100);
    // The overlay mounts over the plot area once uPlot reports it (bbox / dpr).
    expect(await screen.findByText('overlay')).toBeInTheDocument();
    expect(screen.getByRole('img', {name: 'chart'})).toBeInTheDocument();
  });

  it('shares one axis when not normalized', async () => {
    render(
      <TimeSeriesPlot
        ts={ts}
        channels={[
          {name: 'a', color: '#000', values},
          {name: 'b', color: '#111', values},
        ]}
        range={[0, 99_000]}
        height={200}
        normalize={false}
        timeZone="UTC"
        formatTick={ms => String(ms)}
      />
    );
    const plot = instances[instances.length - 1];
    expect(plot.opts.series.slice(1).map(s => s.scale)).toEqual(['y', 'y']);
    // ready 훅이 microtask 로 plot 영역을 알려 state 를 바꾼다 — 그 갱신을 흘려보낸다.
    await act(async () => {});
  });

  describe('time axis labels', () => {
    const DAY = 86_400_000;
    const WEEK_START = Date.UTC(2026, 0, 5);

    async function xAxisOf(range: [number, number], timeZone: string) {
      render(
        <TimeSeriesPlot
          ts={ts}
          channels={[{name: 'a', color: '#000', values}]}
          range={range}
          height={200}
          timeZone={timeZone}
          formatTick={(ms, dayStart) => `${dayStart ? 'date' : 'clock'}:${ms}`}
        />
      );
      await act(async () => {});
      const plot = instances[instances.length - 1];
      const axis = plot.opts.axes[0];
      const draw = () => axis.values!(plot, axis.splits!(plot));
      return {draw};
    }

    it('labels every midnight of a week-long range with its date', async () => {
      const {draw} = await xAxisOf([WEEK_START, WEEK_START + 7 * DAY], 'UTC');
      // The last midnight sits at the right edge of the range.
      expect(draw()).toEqual(
        Array.from({length: 8}, (_, day) => `date:${WEEK_START + day * DAY}`)
      );
    });

    it('labels a redraw with a handful of time-zone lookups', async () => {
      const {draw} = await xAxisOf([WEEK_START, WEEK_START + 7 * DAY], 'Asia/Seoul');
      const lookups = vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts');
      try {
        const labels = draw();
        expect(labels.length).toBeGreaterThan(0);
        // Once per tick, not once per tick for every label (tens of thousands).
        expect(lookups.mock.calls.length).toBeLessThan(200);
      } finally {
        lookups.mockRestore();
      }
    });
  });
});
