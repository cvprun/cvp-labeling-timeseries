import type {DemoSampleSet} from '~/intake/demo-samples';

/** 시계열 데모 샘플(`public/samples/`). labeling.cvp.run 의 공식 데이터셋에서 Parquet 로 바꾼 파일을 옮겼다. */
export const DEMO_SAMPLES: readonly DemoSampleSet[] = [
  {
    id: 'occupancy',
    name: 'UCI Occupancy Detection',
    files: [
      'occupancy/occupancy-training.parquet',
      'occupancy/occupancy-test.parquet',
      'occupancy/occupancy-test2.parquet',
    ],
    bytes: 361_169,
    thumb: 'occupancy/thumb.png',
    license: 'CC BY 4.0',
    source: 'https://archive.ics.uci.edu/dataset/357/occupancy+detection',
  },
  {
    id: 'appliances',
    name: 'UCI Appliances Energy',
    files: ['appliances-energy/appliances-energy.parquet'],
    bytes: 1_063_119,
    thumb: 'appliances-energy/thumb.png',
    license: 'CC BY 4.0',
    source: 'https://archive.ics.uci.edu/dataset/374/appliances+energy+prediction',
  },
];
