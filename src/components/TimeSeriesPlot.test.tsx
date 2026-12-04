import {act, render, screen} from '@testing-library/react';
import type uPlot from 'uplot';
import {afterEach, describe, expect, it, vi} from 'vitest';

import TimeSeriesPlot from '@/components/TimeSeriesPlot';

/** uPlot hands a value scale the min and max of the points inside the view. */
type YRange = (
  u: unknown,
  min: number | null,
  max: number | null,
  key: string
) => [number | null, number | null];

interface FakeOpts {
  series: Array<{scale?: string; width?: number}>;
  scales: {x: {range: () => number[]}} & Record<string, {range?: YRange} | undefined>;
  axes: Array<{
    splits?: (u: unknown) => number[];
    values?: (u: unknown, splits: number[]) => string[];
  }>;
  hooks?: {
    ready?: Array<(u: unknown) => void>;
    setSize?: Array<(u: unknown) => void>;
  };
}

const instances = vi.hoisted(
  () =>
    [] as Array<{
      opts: FakeOpts;
      series: Array<{width?: number}>;
      data: unknown[];
      destroyed: boolean;
    }>
);

vi.mock('uplot', async () => {
  const actual = await vi.importActual<{default: typeof uPlot}>('uplot');
  class FakePlot {
    static rangeNum = actual.default.rangeNum;
    opts: FakeOpts;
    /** uPlot's own series objects, which it reads when it draws. */
    series: Array<{width?: number}>;
    data: unknown[] = [];
    destroyed = false;
    bbox = {left: 104, top: 16, width: 800, height: 300};
    width = 600;
    over = document.createElement('div');
    cursor = {left: -1};
    constructor(opts: FakeOpts, data: unknown[]) {
      this.opts = opts;
      this.series = opts.series.map(s => ({...s}));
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

  describe('value scales', () => {
    // 0 … 99 and 5000 … 4010, one point a second.
    const rising = Float64Array.from({length: 100}, (_, i) => i);
    const falling = Float64Array.from({length: 100}, (_, i) => 5000 - i * 10);
    const pair = [
      {name: 'a', color: '#000', values: rising},
      {name: 'b', color: '#111', values: falling},
    ];

    function plotOf(range: [number, number], normalize: boolean, channels = pair) {
      return (
        <TimeSeriesPlot
          ts={ts}
          channels={channels}
          range={range}
          height={200}
          normalize={normalize}
          timeZone="UTC"
          formatTick={ms => String(ms)}
        />
      );
    }
    async function scalesAt(
      range: [number, number],
      normalize = true,
      channels = pair
    ) {
      const view = render(plotOf(range, normalize, channels));
      await act(async () => {});
      const plot = instances[instances.length - 1];
      const scale = (key: string, inView: [number | null, number | null]) => {
        const fit = plot.opts.scales[key]?.range;
        if (!fit) throw new Error(`scale ${key} is fitted to the points in view`);
        return fit(plot, inView[0], inView[1], key);
      };
      return {scale, view};
    }

    it('keeps each channel on its whole-series scale at any zoom', async () => {
      const full = await scalesAt([0, 99_000]);
      const a = full.scale('y0', [0, 99]);
      const b = full.scale('y1', [4010, 5000]);
      expect(a[0]).toBeLessThanOrEqual(0);
      expect(a[1]).toBeGreaterThanOrEqual(99);
      expect(b[0]).toBeLessThanOrEqual(4010);
      expect(b[1]).toBeGreaterThanOrEqual(5000);

      // Three points in view, then two after one zoom step, then none (the
      // view sits between two points): the lines must not be rescaled.
      const zoomed = await scalesAt([40_500, 43_500]);
      expect(zoomed.scale('y0', [41, 43])).toEqual(a);
      expect(zoomed.scale('y1', [4570, 4590])).toEqual(b);
      expect(zoomed.scale('y0', [42, 43])).toEqual(a);
      expect(zoomed.scale('y1', [4570, 4580])).toEqual(b);
      expect(zoomed.scale('y0', [null, null])).toEqual(a);
    });

    it('fits the shared axis to every channel when not normalized', async () => {
      const {scale} = await scalesAt([40_500, 43_500], false);
      const shared = scale('y', [41, 4590]);
      expect(shared[0]).toBeLessThanOrEqual(0);
      expect(shared[1]).toBeGreaterThanOrEqual(5000);
      expect(scale('y', [42, 4580])).toEqual(shared);
    });

    it('follows the series when its values change', async () => {
      const {scale, view} = await scalesAt([0, 99_000]);
      const before = scale('y0', [0, 99]);
      const doubled = [{...pair[0], values: rising.map(v => v * 2)}, pair[1]];
      view.rerender(plotOf([0, 99_000], true, doubled));
      await act(async () => {});
      const after = scale('y0', [0, 198]);
      expect(after).not.toEqual(before);
      expect(after[1]).toBeGreaterThanOrEqual(198);
    });

    it('leaves a channel without values unscaled', async () => {
      const empty = [
        {name: 'a', color: '#000', values: new Float64Array(100).fill(NaN)},
      ];
      const {scale} = await scalesAt([0, 99_000], true, empty);
      expect(scale('y0', [null, null])).toEqual([null, null]);
    });
  });

  describe('line width', () => {
    function setPixelRatio(ratio: number) {
      Object.defineProperty(window, 'devicePixelRatio', {
        configurable: true,
        value: ratio,
      });
    }
    const initialRatio = window.devicePixelRatio;
    afterEach(() => setPixelRatio(initialRatio));

    async function plotAt(ratio: number) {
      setPixelRatio(ratio);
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
        />
      );
      await act(async () => {});
      return instances[instances.length - 1];
    }
    /** Device pixels uPlot strokes a series with (it scales the CSS width by the ratio). */
    const devicePx = (series: Array<{width?: number}>, ratio: number) =>
      series.slice(1).map(s => Math.round((s.width ?? NaN) * ratio * 1000) / 1000);

    // A stroke wider than one device pixel takes hundreds of ms to rasterize
    // once the series is dense, on a GPU as well.
    it.each([1, 1.25, 2])(
      'draws every series one device pixel wide at ratio %s',
      async ratio => {
        const plot = await plotAt(ratio);
        expect(devicePx(plot.opts.series, ratio)).toEqual([1, 1]);
      }
    );

    it('stays one device pixel wide when the pixel ratio changes', async () => {
      const plot = await plotAt(1);
      // Browser zoom, or the window moving to another display: uPlot resizes.
      setPixelRatio(2);
      plot.opts.hooks?.setSize?.forEach(hook => hook(plot));
      expect(devicePx(plot.series, 2)).toEqual([1, 1]);
      await act(async () => {});
    });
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
