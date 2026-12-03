# host 포트

편집기(`TimeSeriesEditor`)는 데이터를 직접 읽거나 쓰지 않는다. 편집기를 그리는 쪽(host)이 `TimeSeriesEditorHost`
(`src/host/host.ts`)를 구현해 `EditorHostProvider` 로 준다. 데모 앱의 구현은 `demo/host/` 에 있다.

```tsx
import {
  EditorHostProvider,
  TimeSeriesEditor,
  editorTsI18n,
} from '@cvprun/labeling-timeseries';
import '@cvprun/labeling-timeseries/style.css';

<EditorHostProvider host={HOST}>
  <TimeSeriesEditor
    sampleId={sampleId}
    datasetId={datasetId}
    mode={mode}
    onModeChange={setMode}
    onOpenSample={setSampleId}
    onOpenClasses={openClassDialog}
  />
</EditorHostProvider>;
```

## 꼴

```ts
export interface HostQuery<T> {
  data: T | undefined;
  isLoading: boolean;
}
export interface HostMutation<V, R = unknown> {
  mutate(vars: V): void;
  mutateAsync(vars: V): Promise<R>;
  isPending: boolean;
}
```

항목의 이름은 `use` 로 시작하고 React 훅처럼 불린다. 편집기는 렌더마다 같은 순서로 부르므로 항목 안에서 훅을
써도 된다(React Query · `useSyncExternalStore` 등).

## 항목

| 항목                                                   | 뜻                                                                                             | 필수   |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ------ |
| `useSample(sampleId)`                                  | 샘플 행(`TsSample`). `metadata.ts` 에 시리즈 메타데이터(`TimeSeriesSampleMeta`)가 있다         | 예     |
| `useSiblingSamples(datasetId)`                         | 샘플 순서(`{id}[]`). 이전 · 다음 샘플 이동(PageUp · PageDown)에 쓴다                           | 예     |
| `useAnnotations(sampleId)`                             | 샘플의 어노테이션 행(`AnnotationRow[]`)                                                        | 예     |
| `useReplaceAnnotations()`                              | `{sampleId, items: SaveItem[]}` 로 샘플의 어노테이션을 통째로 바꾼다. 편집기가 자동 저장한다   | 예     |
| `useClasses(datasetId)`                                | 클래스(`TsClass[]`). 편집기는 `geometry_type` 이 `time_range` · `classification` 인 것을 쓴다  | 예     |
| `useWritable(datasetId)`                               | 쓸 수 있는가와 잠긴 까닭(`manual` · `importing`). 잠기면 편집기 위에 띠가 뜨고 저장하지 않는다 | 예     |
| `useTimeSeriesColumns(datasetId, sampleId, updatedAt)` | 시리즈의 열(`TimeSeriesColumns`: UTC ms 의 `ts` 와 채널마다의 값)                              | 예     |
| `useFormatDateTime()`                                  | 시각 표시(`TsDateTimeFormat`)와 시간대                                                         | 예     |
| `useIsDarkTheme()`                                     | 어두운 화면인가(차트 색)                                                                       | 예     |
| `saveErrorKind(error)`                                 | 저장 실패의 갈래(`conflict` · `locked` · `failed`)                                             | 예     |
| `errorText(error)`                                     | 오류를 사람이 읽을 문구로                                                                      | 예     |
| `sampleStatus?`                                        | 선택 묶음. 아래 절                                                                             | 아니오 |

- host 객체는 모듈 상수로 둔다. 렌더마다 바뀌면 훅 호출 순서가 보장되지 않는다
- host 가 주는 행은 넓은 꼴이다(`geometry_type: string`, `geometry: unknown`). 편집기가 좁힌다
- 저장은 샘플의 어노테이션을 통째로 바꾼다. 편집기는 자기가 다루지 않는 `geometry_type` 의 행을 받은 그대로 돌려보낸다
- 주소 · 제목 줄 · 불러오는 중 · 없는 샘플은 host 가 맡는다. 편집기는 받은 영역을 채운다

## 선택 묶음

묶음을 주면 그 기능이 켜지고 빼면 꺼진다. 편집기는 `useHostFeatures()` 로 묶음의 있고 없음을 읽고, 없는 묶음의
훅은 아무것도 하지 않는 값을 돌려준다.

| 묶음            | 항목                              | 있을 때                                                          | 없을 때                     |
| --------------- | --------------------------------- | ---------------------------------------------------------------- | --------------------------- |
| `sampleStatus?` | `useUpdateSampleStatus(sampleId)` | 처음 라벨을 저장할 때 `unlabeled` 샘플을 `in_progress` 로 바꾼다 | 샘플 상태를 건드리지 않는다 |

데모 앱은 `sampleStatus` 를 주지 않는다.

## props

| prop             | 뜻                                                                          |
| ---------------- | --------------------------------------------------------------------------- |
| `sampleId`       | 그릴 샘플                                                                   |
| `datasetId`      | 샘플의 데이터셋(클래스 · 순서 · 쓰기 가능을 읽는 열쇠)                      |
| `mode`           | `ranges`(구간 · 사건 라벨링) · `windows`(일정 길이 창 분류). host 의 상태다 |
| `onModeChange`   | 모드를 바꾼다                                                               |
| `onOpenSample`   | 이전 · 다음 샘플로 간다                                                     |
| `onOpenClasses?` | 클래스 관리를 연다. 클래스가 없을 때 안내 단추로 쓴다. 없으면 단추가 없다   |

## host 가 갖출 것

| 항목      | 내용                                                                                                                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| host 포트 | `EditorHostProvider` 에 위 포트를 구현한 모듈 상수를 준다                                                                                                                                               |
| 문구      | `editorTsI18n`(`{ns, resources: {ko, en}}`)을 i18next 에 등록한다. 네임스페이스는 `editorTs` 다                                                                                                         |
| 토스트    | `sonner` 의 `<Toaster>` 를 그린다. 편집기는 `toast` 를 직접 부른다                                                                                                                                      |
| CSS       | Tailwind v4 를 쓰면 자기 CSS 에서 `@cvprun/labeling-timeseries/theme.css` 를 가져오고 `@source` 로 패키지를 가리킨다. 쓰지 않으면 컴파일한 `style.css` 를 가져온다. 어두운 화면은 `<html class="dark">` |
| 번들러    | 라이브러리 JS 가 `uplot/dist/uPlot.min.css` 를 가져온다. CSS import 를 다루는 번들러(Vite 등)를 쓴다                                                                                                    |
| 화면 크기 | 편집기는 받은 영역을 채운다. 부모에 높이를 준다                                                                                                                                                         |
