import {describe, expect, it} from 'vitest';

import {buildCvp} from '~/cvp/build';
import {addClass, replaceAnnotations} from '~/host/actions';
import {createStore, EMPTY_STATE, type DemoState} from '~/host/store';
import {ingestFiles} from '~/intake/ingest';

const CSV = ['time,v', '2026-01-01T00:00:00Z,1', '2026-01-01T00:00:01Z,2'].join('\n');

describe('ingestFiles', () => {
  it('opens series, skips unknown files and resumes from an export', async () => {
    const first = createStore<DemoState>(EMPTY_STATE);
    const summary = await ingestFiles(
      first,
      [new File([CSV], 'press.csv'), new File(['x'], 'photo.png')],
      'UTC'
    );
    expect(summary).toMatchObject({added: 1, duplicates: [], cvp: null});
    expect(summary.skipped).toEqual([{file: 'photo.png', reason: 'unsupported'}]);

    const cls = addClass(first, {name: 'anomaly', color: '#ff0000'});
    if (typeof cls === 'string') throw new Error(cls);
    const sample = first.getState().samples[0];
    replaceAnnotations(first, sample.id, [
      {
        classId: cls.id,
        geometryType: 'time_range',
        geometry: {start_ms: 0, end_ms: 500},
      },
    ]);
    const exported = JSON.stringify(buildCvp(first.getState()));

    // 새로 고친 뒤: cvp.json 을 원본보다 먼저 놓아도 라벨이 돌아온다.
    const second = createStore<DemoState>(EMPTY_STATE);
    const resumed = await ingestFiles(
      second,
      [new File([exported], 'cvp.json'), new File([CSV], 'press.csv')],
      'UTC'
    );
    expect(resumed.cvp).toMatchObject({
      samples: 1,
      annotations: 1,
      classes: 1,
      unmatched: 0,
    });
    const state = second.getState();
    expect(state.classes.map(c => c.name)).toEqual(['anomaly']);
    expect(state.annotations[state.samples[0].id][0].geometry).toEqual({
      start_ms: 0,
      end_ms: 500,
    });
    expect(state.dirtySinceExport).toBe(false);
  });

  it('reports a JSON file that is not CVP', async () => {
    const store = createStore<DemoState>(EMPTY_STATE);
    const summary = await ingestFiles(
      store,
      [new File(['{"a":1}'], 'other.json')],
      'UTC'
    );
    expect(summary.skipped).toEqual([{file: 'other.json', reason: 'notCvp'}]);
  });
});
