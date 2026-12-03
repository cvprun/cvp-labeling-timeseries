/**
 * host 포트를 앱의 데이터 훅과 같은 이름의 훅으로 부른다. 편집기 코드는 이 파일만 가져온다. 이름이 `use` 로
 * 시작하므로 훅 규칙 lint 가 그대로 적용된다.
 */
import {useHost} from '@/host/context';
import type {HostMutation, SaveErrorKind, TsSampleStatus} from '@/host/host';

/** 선택 묶음이 없을 때 돌려주는 아무것도 하지 않는 변경. 모듈 상수라 렌더마다 같은 값이다. */
const NOOP_MUTATION: HostMutation<never> = {
  mutate: () => {},
  mutateAsync: () => Promise.resolve(undefined),
  isPending: false,
};

/** host 가 준 선택 묶음(docs/guides/host-port.md "선택 묶음"). */
export interface TsHostFeatures {
  sampleStatus: boolean;
}

export function useHostFeatures(): TsHostFeatures {
  const host = useHost();
  return {sampleStatus: host.sampleStatus !== undefined};
}

export function useSample(sampleId: string | undefined) {
  return useHost().useSample(sampleId);
}

export function useSiblingSamples(datasetId: string | undefined) {
  return useHost().useSiblingSamples(datasetId);
}

export function useAnnotations(sampleId: string | undefined) {
  return useHost().useAnnotations(sampleId);
}

export function useReplaceAnnotations() {
  return useHost().useReplaceAnnotations();
}

export function useClasses(datasetId: string | undefined) {
  return useHost().useClasses(datasetId);
}

/** 샘플의 작업 상태를 바꾼다. `sampleStatus` 묶음이 없으면 아무것도 하지 않는다. */
export function useUpdateSampleStatus(
  sampleId: string | undefined
): HostMutation<{status: TsSampleStatus}> {
  // host 는 편집기가 떠 있는 동안 바뀌지 않으므로 묶음의 있고 없음도 렌더마다 같다.
  const feature = useHost().sampleStatus;
  return feature ? feature.useUpdateSampleStatus(sampleId) : NOOP_MUTATION;
}

export function useWritable(datasetId: string | undefined) {
  return useHost().useWritable(datasetId);
}

export function useTimeSeriesColumns(
  datasetId: string | undefined,
  sampleId: string | undefined,
  updatedAt: string | undefined
) {
  return useHost().useTimeSeriesColumns(datasetId, sampleId, updatedAt);
}

export function useFormatDateTime() {
  return useHost().useFormatDateTime();
}

export function useIsDarkTheme() {
  return useHost().useIsDarkTheme();
}

/** 저장 실패의 갈래와 오류 문구. 훅이 아닌 함수를 렌더 중에 꺼내 둔다. */
export function useHostErrors(): {
  saveErrorKind: (error: unknown) => SaveErrorKind;
  errorText: (error: unknown) => string;
} {
  const host = useHost();
  return {saveErrorKind: host.saveErrorKind, errorText: host.errorText};
}
