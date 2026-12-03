/**
 * 메모리의 작업 → CVP 네이티브 매니페스트(`cvp.json`). labeling.cvp.run 의 내보내기(`buildCvp`)와 같은 꼴에
 * 어노테이션의 `track_id` 를 더했다. labeling 의 CVP 업로드가 같은 파일을 읽는다(모르는 칸은 무시한다).
 */
import type {AnnotationRow, TsClass, TsSample} from '@cvprun/labeling-timeseries';

export const CVP_DATASET = {id: 'local', name: 'cvp-labeling-timeseries'} as const;

export interface CvpBundle {
  version: '1.0';
  exported_at: string;
  dataset: {id: string; name: string};
  classes: Array<{
    id: string;
    name: string;
    color: string;
    geometry_type: string;
    sort_order: number;
  }>;
  samples: Array<{
    id: string;
    name: string;
    storage_key: string;
    mime_type: string;
    width: number | null;
    height: number | null;
    sample_type: string;
  }>;
  annotations: Array<{
    sample_name: string;
    class_name: string;
    geometry_type: string;
    geometry: Record<string, unknown>;
    frame_index: number | null;
    track_id: string | null;
    is_locked: boolean;
    is_hidden: boolean;
  }>;
}

export interface CvpSource {
  samples: readonly TsSample[];
  classes: readonly TsClass[];
  annotations: Readonly<Record<string, readonly AnnotationRow[]>>;
}

/** 시계열 샘플의 MIME(labeling 이 정규화한 Parquet 를 올리는 꼴). */
const SERIES_MIME = 'application/vnd.apache.parquet';

/** `sampleId` 를 주면 그 샘플만 담는다. */
export function buildCvp(
  source: CvpSource,
  options: {sampleId?: string; now?: Date} = {}
): CvpBundle {
  const samples = options.sampleId
    ? source.samples.filter(s => s.id === options.sampleId)
    : source.samples;
  const classById = new Map(source.classes.map(c => [c.id, c]));

  const annotations: CvpBundle['annotations'] = [];
  for (const sample of samples) {
    for (const ann of source.annotations[sample.id] ?? []) {
      const cls = classById.get(ann.class_id);
      if (!cls) continue;
      annotations.push({
        sample_name: sample.name,
        class_name: cls.name,
        geometry_type: ann.geometry_type,
        geometry: (ann.geometry ?? {}) as Record<string, unknown>,
        frame_index: ann.frame_index,
        track_id: ann.track_id,
        is_locked: ann.is_locked,
        is_hidden: ann.is_hidden,
      });
    }
  }

  return {
    version: '1.0',
    exported_at: (options.now ?? new Date()).toISOString(),
    dataset: {...CVP_DATASET},
    classes: source.classes.map((c, i) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      geometry_type: c.geometry_type,
      sort_order: i,
    })),
    samples: samples.map(s => ({
      id: s.id,
      name: s.name,
      storage_key: s.name,
      mime_type: SERIES_MIME,
      width: null,
      height: null,
      sample_type: 'time_series',
    })),
    annotations,
  };
}

/** 내려받을 파일 이름. */
export function cvpFileName(sampleName?: string): string {
  if (!sampleName) return 'cvp.json';
  const stem = sampleName.replace(/\.[^.]+$/, '');
  return `${stem}.cvp.json`;
}
