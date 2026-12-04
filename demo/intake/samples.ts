import type {DemoSampleSet} from '~/intake/demo-samples';

/**
 * 시계열 데모 샘플(`public/samples/`). labeling.cvp.run 의 공식 데이터셋에서 Parquet 로 바꾼 파일을 옮겼다. 라벨
 * 파일은 그 manifest 를 `scripts/official-cvp.mjs` 로 바꾼 것이다(Occupancy: 재실 · 빈 방 구간). Air Quality 는
 * 공식 데이터셋에 없어 UCI 원본 CSV 를 `scripts/air-quality-sample.mjs` 로 같은 규약의 Parquet 로 바꿨다(라벨 없음).
 */
export const DEMO_SAMPLES: readonly DemoSampleSet[] = [
  {
    id: 'occupancy',
    name: 'UCI Occupancy Detection',
    files: [
      'occupancy/occupancy-training.parquet',
      'occupancy/occupancy-test.parquet',
      'occupancy/occupancy-test2.parquet',
      'occupancy/occupancy.cvp.json',
    ],
    bytes: 381_552,
    labels: 117,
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
  {
    id: 'airQuality',
    name: 'UCI Air Quality',
    files: ['air-quality/air-quality.parquet'],
    bytes: 263_293,
    thumb: 'air-quality/thumb.png',
    license: 'CC BY 4.0',
    source: 'https://archive.ics.uci.edu/dataset/360/air+quality',
  },
];
