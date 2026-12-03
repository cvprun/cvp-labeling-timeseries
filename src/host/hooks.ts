/**
 * host 포트를 앱의 데이터 훅과 같은 이름의 훅으로 부른다. 편집기 코드는 이 파일만 가져온다. 이름이 `use` 로
 * 시작하므로 훅 규칙 lint 가 그대로 적용된다.
 */
import {useHost} from '@/host/context';
import type {SaveErrorKind} from '@/host/host';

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

export function useUpdateSample(sampleId: string | undefined) {
  return useHost().useUpdateSample(sampleId);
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
