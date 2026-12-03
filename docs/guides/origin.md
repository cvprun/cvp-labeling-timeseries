# 이식 기준

이 저장소의 라이브러리(`src/`)와 데모의 파일 읽기(`demo/intake/`) · CVP 읽기(`demo/cvp/parse.ts`)는
[labeling.cvp.run](https://labeling.cvp.run) 의 코드를 옮겨 온 것이다. 그쪽과 차이를 따질 때 아래 기준을 쓴다.

| 항목      | 값                                                                                                                   |
| --------- | -------------------------------------------------------------------------------------------------------------------- |
| 기준 커밋 | labeling.cvp.run `16c20aa`(2026-12-03)                                                                               |
| 편집기    | `src/react-app/editor/timeseries/` → `src/`(별칭 `@/editor/timeseries/` → `@/`)                                      |
| 파일 읽기 | `src/react-app/lib/timeseries/{sources,schema,normalize,tz}.ts` → `demo/intake/`(Parquet 쓰기는 시험용으로만)        |
| CVP 읽기  | `src/react-app/lib/dataset-import/cvp.ts` → `demo/cvp/parse.ts`(`track_id` · `is_locked` · `is_hidden` 을 더 읽는다) |
| CVP 쓰기  | `src/worker/formats/cvp.ts` 의 꼴 → `demo/cvp/build.ts`(`track_id` 를 더한다)                                        |
| 화면 토큰 | `src/react-app/index.css` → `src/styles/theme.css`(첫 줄 `@import 'tailwindcss'` 만 뺐다)                            |

옮기며 바꾼 것:

- `react-router-dom` 을 걷어 냈다(`ui/button.tsx` 의 `ButtonLink` 삭제). 클래스 안내는 링크(`classesHref`)가 아니라
  `onOpenClasses` 콜백이다
- 샘플 작업 상태는 선택 묶음 `sampleStatus` 로 옮겼다(`useUpdateSample` 삭제). [host 포트](host-port.md)
- 공개 진입점이 host 가 쓰는 행 · 메타데이터 타입을 더 내보낸다
