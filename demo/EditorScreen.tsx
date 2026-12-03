import {
  EditorHostProvider,
  TimeSeriesEditor,
  type TimeSeriesEditorMode,
} from '@cvprun/labeling-timeseries';

import {openSample} from '~/host/actions';
import {DEMO_HOST} from '~/host/host';
import {DATASET_ID, demoStore} from '~/host/store';

export interface EditorScreenProps {
  sampleId: string;
  mode: TimeSeriesEditorMode;
  onModeChange: (mode: TimeSeriesEditorMode) => void;
  onOpenClasses: () => void;
}

/**
 * 편집기 화면. 차트(uPlot)와 편집기 코드가 커서 `App` 이 처음 샘플을 열 때 늦게 읽는다(빈 화면은 가볍게 뜬다).
 */
export default function EditorScreen({
  sampleId,
  mode,
  onModeChange,
  onOpenClasses,
}: EditorScreenProps) {
  return (
    <EditorHostProvider host={DEMO_HOST}>
      <TimeSeriesEditor
        sampleId={sampleId}
        datasetId={DATASET_ID}
        mode={mode}
        onModeChange={onModeChange}
        onOpenSample={id => openSample(demoStore, id)}
        onOpenClasses={onOpenClasses}
      />
    </EditorHostProvider>
  );
}
