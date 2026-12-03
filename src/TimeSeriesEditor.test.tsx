import {useEffect, type ReactNode} from 'react';

import {act, fireEvent, screen} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import type {TimeSeriesEditorHost} from '@/host/host';
import {createFakeHost, renderWithHost} from '@/host/testing';
import {stubVirtualLayout} from '@/lib/virtual-layout.testing';
import {useTimeSeriesEditor} from '@/store/timeseries-editor';
import TimeSeriesEditor from '@/TimeSeriesEditor';
import type {AnnotationRow} from '@/types/annotation';
import type {TimeSeriesEditorMode} from '@/types/timeseries';

const h = vi.hoisted(() => ({
  mode: 'ranges' as 'ranges' | 'windows',
  setMode: vi.fn(),
  openSample: vi.fn(),
  replace: vi.fn(),
  updateSample: vi.fn(),
  annotations: [] as unknown[],
  download: vi.fn(),
}));

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({t: (key: string) => key}),
}));
vi.mock('@/lib/download', () => ({downloadBlob: h.download}));

const META = {
  version: 1 as const,
  series_id: 'press-01',
  timezone: 'UTC',
  start_ms: 0,
  end_ms: 9000,
  rows: 10,
  interval_ms: 1000,
  regular: true,
  channels: [
    {name: 'temp', role: 'target' as const, dtype: 'f64' as const},
    {name: 'state', role: 'covariate_known' as const, dtype: 'str' as const},
  ],
};
const SAMPLE = {
  id: 's1',
  dataset_id: 'd1',
  name: 'press-01.parquet',
  status: 'in_progress' as const,
  metadata: {ts: META},
  updated_at: 'u',
};
const SIBLINGS = [{id: 's0'}, {id: 's1'}, {id: 's2'}];
const CLASSES = [
  {
    id: 'c1',
    name: 'anomaly',
    color: '#e5484d',
    geometry_type: 'time_range',
    hotkey: '1',
  },
  {
    id: 'c2',
    name: 'downtime',
    color: '#6e56cf',
    geometry_type: 'time_range',
    hotkey: '2',
  },
  {
    id: 'c3',
    name: 'frame',
    color: '#000000',
    geometry_type: 'classification',
    hotkey: null,
  },
];
const SERIES = {
  data: {
    columns: {
      ts: Float64Array.from({length: 10}, (_, i) => i * 1000),
      channels: {
        temp: Float64Array.from({length: 10}, (_, i) => i),
        state: new Array<string | null>(10).fill('a'),
      },
    },
    meta: null,
  },
  isError: false,
  error: null,
};
const DATE_TIME = {
  formatDate: (v: number) => `d${v}`,
  formatDateTime: (v: number) => `dt${v}`,
  formatClock: (v: number) => `c${v}`,
  timezone: 'UTC',
};

// 앱의 데이터 훅 대신 가짜 host 를 준다(docs/guides/editor-boundary.md).
const HOST_PARTS = {
  useSample: () => ({data: SAMPLE, isLoading: false}),
  useSiblingSamples: () => ({data: SIBLINGS, isLoading: false}),
  useClasses: () => ({data: CLASSES, isLoading: false}),
  useAnnotations: () => ({data: h.annotations as AnnotationRow[], isLoading: false}),
  useReplaceAnnotations: () => ({
    mutate: vi.fn(),
    mutateAsync: h.replace,
    isPending: false,
  }),
  useTimeSeriesColumns: () => SERIES,
  useFormatDateTime: () => DATE_TIME,
  sampleStatus: {
    useUpdateSampleStatus: () => ({
      mutate: h.updateSample,
      mutateAsync: vi.fn(),
      isPending: false,
    }),
  },
} satisfies Partial<TimeSeriesEditorHost>;
const HOST = createFakeHost(HOST_PARTS);

// The canvas chart is not drawn in jsdom; the overlay is what the page wires up.
// Like the real plot, children may be a render prop taking the plot area
// (the stack view passes one per channel).
const PLOT_AREA = {left: 0, top: 0, width: 900, height: 300};
vi.mock('@/components/TimeSeriesPlot', () => ({
  default: function FakePlot({
    children,
    onArea,
  }: {
    children?: ReactNode | ((area: typeof PLOT_AREA) => ReactNode);
    onArea?: (a: object) => void;
  }) {
    // eslint-disable-next-line react-hooks/exhaustive-deps -- report once, like uPlot's ready hook
    useEffect(() => onArea?.(PLOT_AREA), []);
    return (
      <div data-testid="plot">
        {typeof children === 'function' ? children(PLOT_AREA) : children}
      </div>
    );
  },
}));

class RO {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', RO);

function renderPage(host: TimeSeriesEditorHost = HOST) {
  return renderWithHost(
    <TimeSeriesEditor
      sampleId="s1"
      datasetId="d1"
      mode={h.mode as TimeSeriesEditorMode}
      onModeChange={h.setMode}
      onOpenSample={h.openSample}
    />,
    host
  );
}

describe('TimeSeriesEditor', () => {
  beforeEach(() => {
    h.annotations = [];
    h.mode = 'ranges';
    h.setMode.mockReset();
    h.openSample.mockReset();
    h.replace.mockReset().mockResolvedValue([]);
    h.updateSample.mockReset();
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
  });

  it('shows the channels, the chart and the whole-series overview', async () => {
    renderPage();
    expect(await screen.findByTestId('plot')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', {name: /temp/})).toBeInTheDocument();
    // String channels are not plotted.
    expect(screen.queryByRole('checkbox', {name: /state/})).not.toBeInTheDocument();
    expect(
      screen.getByRole('slider', {name: 'annotate.ts.overview'})
    ).toBeInTheDocument();
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
  });

  it('switches tools with letter keys and pans with arrows', async () => {
    renderPage();
    await screen.findByTestId('plot');
    act(() => {
      fireEvent.keyDown(window, {key: 'r'});
    });
    expect(useTimeSeriesEditor.getState().tool).toBe('range');
    act(() => {
      useTimeSeriesEditor.getState().setRange(2000, 4000);
    });
    act(() => {
      fireEvent.keyDown(window, {key: 'ArrowRight'});
    });
    expect(useTimeSeriesEditor.getState().range).toEqual([2200, 4200]);
    act(() => {
      fireEvent.keyDown(window, {key: 'Home'});
    });
    expect(useTimeSeriesEditor.getState().range).toEqual([0, 9000]);
    fireEvent.keyDown(window, {key: 'PageDown'});
    expect(h.openSample).toHaveBeenCalledWith('s2');
  });

  it('draws a range and saves it with the other rows kept', async () => {
    vi.useFakeTimers({shouldAdvanceTime: true});
    h.annotations = [
      {
        id: 'x',
        class_id: 'c3',
        geometry_type: 'classification',
        geometry: {},
        frame_index: null,
        track_id: null,
        is_locked: false,
        is_hidden: false,
      },
    ];
    renderPage();
    const overlay = await screen.findByTestId('ts-overlay');
    act(() => useTimeSeriesEditor.getState().setTool('range'));
    // 900 px plot over 0–9000 ms: 1 px = 10 ms.
    fireEvent.pointerDown(overlay, {button: 0, clientX: 100, pointerId: 1});
    fireEvent.pointerMove(overlay, {clientX: 300, pointerId: 1});
    fireEvent.pointerUp(overlay, {clientX: 300, pointerId: 1});
    expect(useTimeSeriesEditor.getState().labels).toEqual([
      expect.objectContaining({
        classId: 'c1',
        geometry: {start_ms: 1000, end_ms: 3000},
      }),
    ]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(h.replace).toHaveBeenCalledWith({
      sampleId: 's1',
      items: [
        expect.objectContaining({classId: 'c3', geometryType: 'classification'}),
        expect.objectContaining({
          classId: 'c1',
          geometryType: 'time_range',
          geometry: {start_ms: 1000, end_ms: 3000},
        }),
      ],
    });
    expect(useTimeSeriesEditor.getState().dirty).toBe(false);
    vi.useRealTimers();
  });

  it('changes the class with a digit and deletes with Delete', async () => {
    renderPage();
    await screen.findByTestId('ts-overlay');
    let id = '';
    act(() => {
      id = useTimeSeriesEditor
        .getState()
        .addLabel({classId: 'c1', geometry: {start_ms: 0, end_ms: 10}});
    });
    act(() => {
      fireEvent.keyDown(window, {key: '2'});
    });
    expect(useTimeSeriesEditor.getState().labels[0].classId).toBe('c2');
    act(() => {
      fireEvent.keyDown(window, {key: 'Delete'});
    });
    expect(
      useTimeSeriesEditor.getState().labels.find(l => l.id === id)
    ).toBeUndefined();
    act(() => {
      fireEvent.keyDown(window, {key: 'z', ctrlKey: true});
    });
    expect(useTimeSeriesEditor.getState().labels).toHaveLength(1);
  });

  it('cycles overlay → stack → table → overlay with Shift+V', async () => {
    window.localStorage.clear();
    act(() => useTimeSeriesEditor.getState().setViewMode('overlay'));
    renderPage();
    await screen.findByTestId('plot');
    act(() => {
      fireEvent.keyDown(window, {key: 'V', shiftKey: true});
    });
    expect(await screen.findByTestId('ts-stack')).toBeInTheDocument();
    expect(window.localStorage.getItem('cvp.annotate.ts.viewMode')).toBe('"stack"');
    act(() => {
      fireEvent.keyDown(window, {key: 'V', shiftKey: true});
    });
    expect(useTimeSeriesEditor.getState().viewMode).toBe('table');
    expect(screen.queryByTestId('ts-stack')).not.toBeInTheDocument();
    act(() => {
      fireEvent.keyDown(window, {key: 'V', shiftKey: true});
    });
    expect(await screen.findByTestId('plot')).toBeInTheDocument();
  });

  it('classifies windows and moves to the next unlabeled one', async () => {
    h.mode = 'windows';
    renderPage();
    await screen.findByLabelText('annotate.ts.windows.title', {selector: 'ul'});
    // 10 s series, default window (1 h) is longer: one window over it all.
    act(() =>
      useTimeSeriesEditor.getState().setWindow({size_ms: 3000, stride_ms: 3000})
    );
    const cards = await screen.findAllByRole('button', {pressed: false});
    fireEvent.click(cards[0]);
    act(() => {
      fireEvent.keyDown(window, {key: '1'});
    });
    const labels = useTimeSeriesEditor.getState().labels;
    expect(labels).toEqual([
      expect.objectContaining({
        classId: 'c1',
        geometry: {start_ms: 0, end_ms: 3000, kind: 'window'},
      }),
    ]);
    // The next unlabeled window is now selected.
    expect(screen.getByRole('button', {pressed: true})).toHaveTextContent(
      'annotate.ts.windows.unlabeled'
    );
    fireEvent.click(screen.getByRole('radio', {name: 'annotate.ts.mode.ranges'}));
    expect(h.setMode).toHaveBeenCalledWith('ranges');
  });

  describe('table view', () => {
    beforeEach(() => {
      stubVirtualLayout();
      h.download.mockReset();
      act(() => useTimeSeriesEditor.getState().setViewMode('table'));
    });
    afterEach(() => {
      vi.restoreAllMocks();
      act(() => useTimeSeriesEditor.getState().setViewMode('overlay'));
    });

    it('shows the rows with numeric and string channels', async () => {
      renderPage();
      const table = await screen.findByRole('table');
      expect(table.querySelectorAll('tbody tr')).toHaveLength(10);
      const headers = [...table.querySelectorAll('th')].map(th => th.textContent);
      expect(headers).toEqual([
        'annotate.ts.table.time',
        'temp',
        'state',
        'annotate.ts.table.labels',
      ]);
      expect(screen.queryByTestId('plot')).not.toBeInTheDocument();
    });

    it('leaves hidden channels out of the table', async () => {
      renderPage();
      await screen.findByRole('table');
      act(() => useTimeSeriesEditor.getState().toggleChannel('temp'));
      const headers = [...screen.getByRole('table').querySelectorAll('th')].map(
        th => th.textContent
      );
      expect(headers).not.toContain('temp');
      expect(headers).toContain('state');
    });

    it('ignores the chart drawing tool keys', async () => {
      renderPage();
      await screen.findByRole('table');
      act(() => useTimeSeriesEditor.getState().setTool('select'));
      act(() => {
        fireEvent.keyDown(window, {key: 'r'});
      });
      expect(useTimeSeriesEditor.getState().tool).toBe('select');
    });

    it('labels the selected rows with a class key and saves them', async () => {
      vi.useFakeTimers({shouldAdvanceTime: true});
      renderPage();
      const table = await screen.findByRole('table');
      act(() => useTimeSeriesEditor.getState().setCursor(2000));
      const row = (i: number) => table.querySelector(`tr[data-row="${i}"]`)!;
      fireEvent.pointerDown(row(5), {button: 0, shiftKey: true});
      act(() => {
        fireEvent.keyDown(window, {key: '2'});
      });
      expect(useTimeSeriesEditor.getState().labels).toEqual([
        expect.objectContaining({
          classId: 'c2',
          geometry: {start_ms: 2000, end_ms: 5000},
        }),
      ]);
      expect(table.querySelectorAll('tr[aria-selected="true"]')).toHaveLength(0);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(h.replace).toHaveBeenCalledWith({
        sampleId: 's1',
        items: [
          expect.objectContaining({
            classId: 'c2',
            geometryType: 'time_range',
            geometry: {start_ms: 2000, end_ms: 5000},
          }),
        ],
      });
      vi.useRealTimers();
    });

    it('makes one selected row an event', async () => {
      renderPage();
      const table = await screen.findByRole('table');
      act(() => useTimeSeriesEditor.getState().setCursor(7000));
      fireEvent.pointerDown(table.querySelector('tr[data-row="7"]')!, {
        button: 0,
        shiftKey: true,
      });
      fireEvent.click(
        screen.getByRole('button', {name: /annotate.ts.table.createRange/})
      );
      expect(useTimeSeriesEditor.getState().labels).toEqual([
        expect.objectContaining({
          classId: 'c1',
          geometry: {start_ms: 7000, end_ms: 7000, kind: 'event'},
        }),
      ]);
    });

    it('forgets the selection when the range moves', async () => {
      renderPage();
      const table = await screen.findByRole('table');
      act(() => useTimeSeriesEditor.getState().setCursor(2000));
      fireEvent.pointerDown(table.querySelector('tr[data-row="4"]')!, {
        button: 0,
        shiftKey: true,
      });
      act(() => useTimeSeriesEditor.getState().setRange(1000, 8000));
      act(() => {
        fireEvent.keyDown(window, {key: '2'});
      });
      // No selection: the digit picks the class for new labels instead.
      expect(useTimeSeriesEditor.getState().labels).toEqual([]);
      expect(useTimeSeriesEditor.getState().activeClassId).toBe('c2');
    });

    it('downloads the visible range as CSV', async () => {
      renderPage();
      await screen.findByRole('table');
      act(() => {
        useTimeSeriesEditor.getState().setRange(2000, 4000);
        useTimeSeriesEditor
          .getState()
          .addLabel({classId: 'c2', geometry: {start_ms: 3000, end_ms: 5000}});
      });
      fireEvent.click(screen.getByRole('button', {name: /annotate.ts.table.csv/}));
      expect(h.download).toHaveBeenCalledTimes(1);
      const [blob, name] = h.download.mock.calls[0] as [Blob, string];
      expect(name).toBe('press-01-1970-01-01.csv');
      expect((await blob.text()).split('\n')).toEqual([
        'timestamp,ts_ms,temp,state,labels',
        '1970-01-01T00:00:02.000Z,2000,2,a,',
        '1970-01-01T00:00:03.000Z,3000,3,a,downtime',
        '1970-01-01T00:00:04.000Z,4000,4,a,downtime',
        '',
      ]);
    });
  });
});

describe('TimeSeriesEditor sample status bundle', () => {
  const UNLABELED = {...SAMPLE, status: 'unlabeled' as const};

  beforeEach(() => {
    h.annotations = [];
    h.mode = 'ranges';
    h.replace.mockReset().mockResolvedValue([]);
    h.updateSample.mockReset();
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
  });

  async function drawAndSave(host: TimeSeriesEditorHost) {
    vi.useFakeTimers({shouldAdvanceTime: true});
    renderPage(host);
    const overlay = await screen.findByTestId('ts-overlay');
    act(() => useTimeSeriesEditor.getState().setTool('range'));
    fireEvent.pointerDown(overlay, {button: 0, clientX: 100, pointerId: 1});
    fireEvent.pointerMove(overlay, {clientX: 300, pointerId: 1});
    fireEvent.pointerUp(overlay, {clientX: 300, pointerId: 1});
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    vi.useRealTimers();
  }

  it('marks an unlabeled sample in progress after the first save', async () => {
    await drawAndSave(
      createFakeHost({
        ...HOST_PARTS,
        useSample: () => ({data: UNLABELED, isLoading: false}),
      })
    );
    expect(h.replace).toHaveBeenCalled();
    expect(h.updateSample).toHaveBeenCalledWith({status: 'in_progress'});
  });

  it('leaves the status alone without the bundle', async () => {
    await drawAndSave(
      createFakeHost({
        ...HOST_PARTS,
        useSample: () => ({data: UNLABELED, isLoading: false}),
        sampleStatus: undefined,
      })
    );
    expect(h.replace).toHaveBeenCalled();
    expect(h.updateSample).not.toHaveBeenCalled();
  });
});
