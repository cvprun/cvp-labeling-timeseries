/**
 * 데모 앱의 host(docs/guides/host-port.md). 메모리 스토어를 `useSyncExternalStore` 로 읽는다. 모듈 상수다.
 * `sampleStatus` 묶음은 주지 않는다(데모는 작업 상태를 다루지 않는다).
 */
import {useCallback, useMemo, useSyncExternalStore} from 'react';

import type {
  AnnotationRow,
  SaveItem,
  TimeSeriesEditorHost,
  TsSeriesQuery,
} from '@cvprun/labeling-timeseries';

import {useIsDark} from '~/chrome/theme';
import {replaceAnnotations} from '~/host/actions';
import {createDateTimeFormat} from '~/host/datetime';
import {useMemoryMutation} from '~/host/mutation';
import {demoStore, type DemoState, type Store} from '~/host/store';
import {browserTimeZone} from '~/intake/timeseries';

const EMPTY_ROWS: readonly AnnotationRow[] = [];
const WRITABLE = {writable: true, lockReason: null} as const;
const NO_SERIES: TsSeriesQuery = {data: undefined, isError: false, error: null};

/** `store` 를 읽는 host 를 만든다. 앱은 `DEMO_HOST`, 시험은 따로 만든 스토어로 부른다. */
export function createDemoHost(store: Store<DemoState>): TimeSeriesEditorHost {
  function useDemo<T>(select: (state: DemoState) => T): T {
    return useSyncExternalStore(store.subscribe, () => select(store.getState()));
  }
  const dateTime = createDateTimeFormat(browserTimeZone());

  return {
    useSample(sampleId) {
      const sample = useDemo(s => s.samples.find(x => x.id === sampleId));
      return {data: sample, isLoading: false};
    },
    useSiblingSamples() {
      return {data: useDemo(s => s.samples), isLoading: false};
    },
    useAnnotations(sampleId) {
      const rows = useDemo(s => (sampleId ? s.annotations[sampleId] : undefined));
      return {data: rows ?? EMPTY_ROWS, isLoading: false};
    },
    useReplaceAnnotations() {
      const replace = useCallback(
        ({sampleId, items}: {sampleId: string; items: SaveItem[]}) =>
          replaceAnnotations(store, sampleId, items),
        []
      );
      return useMemoryMutation(replace);
    },
    useClasses() {
      return {data: useDemo(s => s.classes), isLoading: false};
    },
    useWritable() {
      return WRITABLE;
    },
    useTimeSeriesColumns(_datasetId, sampleId) {
      const columns = useDemo(s => (sampleId ? s.columns[sampleId] : undefined));
      const sample = useDemo(s => s.samples.find(x => x.id === sampleId));
      const meta = (sample?.metadata.ts ?? null) as TsMetaOrNull;
      return useMemo(
        () =>
          columns ? {data: {columns, meta}, isError: false, error: null} : NO_SERIES,
        [columns, meta]
      );
    },
    useFormatDateTime() {
      return dateTime;
    },
    useIsDarkTheme() {
      return useIsDark();
    },
    saveErrorKind() {
      return 'failed';
    },
    errorText(error) {
      return error instanceof Error ? error.message : String(error);
    },
  };
}

type TsMetaOrNull = NonNullable<TsSeriesQuery['data']>['meta'];

export const DEMO_HOST = createDemoHost(demoStore);
