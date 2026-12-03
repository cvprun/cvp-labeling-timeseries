/**
 * 편집기가 host 와 주고받는 어노테이션 꼴. 앱의 `types/dataset.ts` 를 가져오지 않는다. 앱의 행 타입이 이
 * 꼴을 만족하는지는 앱의 route 파일(host 묶음)에서 tsc 가 본다(docs/guides/editor-boundary.md).
 */

/** 서버의 어노테이션 행. 시계열 편집기는 `time_range` 만 고치고 나머지는 저장 때 그대로 돌려보낸다. */
export interface AnnotationRow {
  id: string;
  class_id: string;
  geometry_type: string;
  geometry: unknown;
  frame_index: number | null;
  track_id: string | null;
  is_locked: boolean;
  is_hidden: boolean;
}

/** 저장(샘플의 어노테이션 통째 교체)에 보내는 항목 하나. */
export interface SaveItem {
  classId: string;
  geometryType: string;
  geometry: unknown;
  frameIndex?: number | null;
  isLocked?: boolean;
  isHidden?: boolean;
  trackId?: string | null;
}

/** 데이터셋이 잠긴 까닭. 잠긴 데이터셋은 저장이 거절된다(423). */
export type DatasetLockReason = 'manual' | 'importing';
