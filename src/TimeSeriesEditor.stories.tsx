import type {Meta, StoryObj} from '@storybook/react-vite';

import {createFakeHost} from '@/host/fake-host';
import EditorHostProvider from '@/host/HostProvider';
import TimeSeriesEditor from '@/TimeSeriesEditor';

const ROWS = 600;
const STEP_MS = 60_000;
const START_MS = Date.UTC(2026, 0, 5, 6);
const ts = Float64Array.from({length: ROWS}, (_, i) => START_MS + i * STEP_MS);
const temp = Float64Array.from({length: ROWS}, (_, i) => 60 + 8 * Math.sin(i / 40));
const pressure = Float64Array.from(
  {length: ROWS},
  (_, i) => 1.2 + 0.3 * Math.cos(i / 25) + (i > 300 && i < 330 ? 0.8 : 0)
);

const META = {
  version: 1 as const,
  series_id: 'press-01',
  timezone: 'UTC',
  start_ms: START_MS,
  end_ms: START_MS + (ROWS - 1) * STEP_MS,
  rows: ROWS,
  interval_ms: STEP_MS,
  regular: true,
  channels: [
    {name: 'temp', role: 'target' as const, dtype: 'f64' as const, unit: '°C'},
    {
      name: 'pressure',
      role: 'covariate_past' as const,
      dtype: 'f64' as const,
      unit: 'bar',
    },
  ],
};

// 앱의 데이터 대신 가짜 host 가 샘플 · 열 · 클래스 · 라벨을 준다(docs/guides/editor-boundary.md).
const HOST = createFakeHost({
  useSample: () => ({
    data: {
      id: 's1',
      dataset_id: 'd1',
      name: 'press-01.parquet',
      status: 'in_progress',
      metadata: {ts: META},
      updated_at: '2026-01-05T06:00:00.000Z',
    },
    isLoading: false,
  }),
  useSiblingSamples: () => ({
    data: [{id: 's0'}, {id: 's1'}, {id: 's2'}],
    isLoading: false,
  }),
  useClasses: () => ({
    data: [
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
    ],
    isLoading: false,
  }),
  useAnnotations: () => ({
    data: [
      {
        id: 'a1',
        class_id: 'c1',
        geometry_type: 'time_range',
        geometry: {
          start_ms: START_MS + 300 * STEP_MS,
          end_ms: START_MS + 330 * STEP_MS,
        },
        frame_index: null,
        track_id: null,
        is_locked: false,
        is_hidden: false,
      },
    ],
    isLoading: false,
  }),
  useTimeSeriesColumns: () => ({
    data: {columns: {ts, channels: {temp, pressure}}, meta: META},
    isError: false,
    error: null,
  }),
});

/** 시계열 편집기. 차트 · 채널 · 라벨 패널을 가짜 host 의 데이터로 그린다. 저장은 아무 데도 가지 않는다. */
const meta = {
  title: 'EditorTimeSeries/TimeSeriesEditor',
  component: TimeSeriesEditor,
  parameters: {layout: 'fullscreen'},
  args: {
    sampleId: 's1',
    datasetId: 'd1',
    mode: 'ranges',
    onModeChange: () => {},
    onOpenSample: () => {},
  },
  decorators: [
    Story => (
      <div className="flex h-screen flex-col">
        <EditorHostProvider host={HOST}>
          <Story />
        </EditorHostProvider>
      </div>
    ),
  ],
} satisfies Meta<typeof TimeSeriesEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ranges: Story = {};

/** 창 분류 모드. */
export const Windows: Story = {args: {mode: 'windows'}};
