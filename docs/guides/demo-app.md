# 데모 앱

`demo/` 는 라이브러리를 쓰는 서버 없는 정적 웹 앱이다. 파일을 끌어다 놓으면 브라우저 메모리에서 라벨링하고,
결과는 CVP JSON 으로 내려받는다. 새로 고치면 작업이 사라진다.

## 구조

| 자리                    | 내용                                                                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `demo/App.tsx`          | 화면 하나(라우터 없음). 위 띠 · 빈 화면 또는 편집기 · 클래스 창 · 지우기 확인 · 놓기 덮개 · 토스트를 조립한다                                           |
| `demo/EditorScreen.tsx` | 편집기 화면. 처음 샘플을 열 때 늦게 읽는다(`React.lazy`)                                                                                                |
| `demo/host/`            | 메모리 스토어(`store.ts`) · 변경 동작(`actions.ts`) · host 포트 구현(`host.ts`) · 시각 표시(`datetime.ts`)                                              |
| `demo/intake/`          | 표 파일 → 시리즈. labeling.cvp.run 의 `lib/timeseries/{sources,schema,normalize,tz}.ts` 사본과 `ingest.ts`, 데모 샘플(`samples.ts` · `demo-samples.ts`) |
| `demo/cvp/`             | CVP 매니페스트 쓰기(`build.ts`) · 읽기(`parse.ts`)                                                                                                      |
| `demo/classes/`         | 클래스 창(이름 · 색 · 더하기 · 고치기 · 지우기)                                                                                                         |
| `demo/chrome/`          | 위 띠(CVP 로고 · 언어 · 테마 · 저장소) · 샘플 고르기 · 빈 화면 · 놓기 · 내려받기 · 테마 · 떠나기 확인                                                   |
| `demo/ui/`              | 단추 · 대화상자 · 입력 칸 · 선택 상자(라이브러리의 `ui/` 는 공개 진입점이 아니라 데모가 사본을 둔다)                                                    |
| `demo/i18n/`            | 데모 문구(`demo` 네임스페이스, ko · en)와 편집기 문구 묶음(`editorTsI18n`) 등록                                                                         |

## 흐름

1. 파일을 놓거나(창 어디든, 폴더도) "파일 추가" 로 고른다
2. `ingest.ts` 가 시계열 파일(CSV · TSV · Parquet · JSON Lines)을 먼저 읽어 샘플로 더하고, 그 뒤에 `.json`(CVP)을
   적용한다. 그래서 놓는 순서와 무관하게 CVP 의 라벨이 같은 이름의 샘플을 찾는다
3. 파일마다 열을 살피고 역할을 추정한다(매핑 단계 화면은 없다). 시간 열이 없거나 읽지 못하면 행 번호(0, 1, 2 …
   ms)를 시간 열로 쓴다. 숫자 열이 없는 파일은 건너뛴다. 시리즈 id 열이 있으면 시리즈마다 샘플 하나다
4. 샘플 이름은 `<시리즈 id>.parquet` 다. labeling.cvp.run 의 업로드가 붙이는 이름과 같아 CVP 파일이 서로 맞는다.
   같은 이름의 샘플이 이미 있으면 건너뛴다
5. 편집기가 자동 저장하면 스토어의 어노테이션이 바뀌고 "내보내지 않은 작업" 이 켜진다. 이 동안 탭을 닫거나 새로
   고치면 브라우저가 묻는다. "모두 내보내기" 가 이를 끈다("이 샘플 내보내기" 는 끄지 않는다)

샘플을 옮겨도 편집기를 다시 만들지 않는다(`EditorScreen` 의 `key` 는 `loadRevision` 뿐이다). labeling 의 화면과
같다. CVP 를 읽으면 다시 만든다.

## 위 띠

왼쪽의 CVP 로고는 <https://www.cvp.run> 을 새 탭으로 연다(데모의 작업을 잃지 않게). 로고는 글자 없는 올빼미 얼굴로,
도형은 app.cvp.run 의 `assets/cvp-face.svg` 사본이다(`demo/chrome/CvpLogo.tsx`). 오른쪽의 언어 · 테마는 아이콘만
보이는 선택 상자(Radix Select, labeling.cvp.run 의 `Switchers.tsx` 와 같은 모양)이고 테마 아이콘은 고른 값(해 · 달 ·
모니터)을 따른다. 저장소 링크는 GitHub 마크다. lucide-react 1.x 는 상표 아이콘을 싣지 않으므로 이 마크만
Octicons(MIT)의 도형을 `demo/chrome/Switchers.tsx` 에 둔다.

탭 아이콘(`public/favicon.svg`)은 app.cvp.run 의 `favicon.svg` 에 이 라이브러리의 배지(초록색 바탕의 신호 선)를
얹은 것이다. 배지의 색과 그림은 `cvp-*` 라이브러리마다 달라 데모를 여럿 열어도 탭에서 구분된다.

## 데모 샘플

샘플이 없으면 빈 화면이 "샘플로 해 보기" 카드를 보인다. 카드를 고르면 `public/samples/` 의 파일을 같은 출처에서
받아(`fetch`) `File` 로 만든 뒤 놓은 파일과 같은 길(`ingestFiles`)로 넣는다. 그래서 CSP 는 `connect-src 'self'` 로
충분하다. 받는 동안 카드가 돌고 다른 카드는 막히며, 받지 못하면 토스트로 알린다. 카드는 한 줄로 놓이고(좁은 화면에서는
세로로 쌓인다) 놓는 곳은 카드 세 장의 너비다. 원본 데이터셋에 라벨이 있으면 묶음에 라벨 파일(`.cvp.json`, CVP
매니페스트)이 함께 들어 있어, 놓은 CVP 처럼 같은 이름의 샘플에 붙는다. 라벨 파일은 labeling.cvp.run 의 공식 데이터셋
manifest 를 `scripts/official-cvp.mjs` 로 바꾼 것이다(클래스 번호를 이름으로 바꾸고 도형은 그대로 옮기며, 쓰는 클래스만
남긴다). 한 줄 JSON 이라 Prettier 는 `public/samples/` 를 보지 않는다(`.prettierignore`).

목록은 `demo/intake/samples.ts`(저장소마다 다르다)이고 지금은 UCI Occupancy Detection(Parquet 3개, 재실 · 빈 방 구간
라벨 117개) · UCI Appliances Energy(Parquet 1개, 라벨 없음) · UCI Air Quality(Parquet 1개, 라벨 없음) 세 묶음이다.
받기(`demo/intake/demo-samples.ts`)와 카드(`demo/chrome/SamplePicker.tsx`)는 세 저장소에서 같은 파일이다. 앞의 둘은
labeling.cvp.run 의 공식 데이터셋(`public/official/`)에서 옮겼다. Air Quality 는 공식 데이터셋에 없어 UCI 원본 CSV 를
`scripts/air-quality-sample.mjs` 로 같은 규약(열 0 `ts` · 채널 DOUBLE · 메타 `cvp.ts`)의 Parquet 로 바꿨다. 원본 시계는
서머타임을 따르지 않아 고정 UTC+1(`Etc/GMT-1`)로 읽고, 9할이 결측인 `NMHC(GT)` 는 뺐다. 파일은 저장소의 MIT 가 아니라
원본의 라이선스를 따른다(`public/samples/LICENSES.md`). 카드는 출처 링크를 함께 보인다. `demo/intake/samples.test.ts` 가
목록의 파일이 있고 크기 합이 맞는지 본다. 라이브러리 빌드는 `public/` 을 옮기지 않으므로(`copyPublicDir: false`) npm
패키지에는 들어가지 않는다.

## 경계

| 자리         | 가져올 수 있는 것                                                                  |
| ------------ | ---------------------------------------------------------------------------------- |
| `src/`       | `@/…`(자기 `src/`)와 npm 패키지                                                    |
| `demo/`      | `~/…`(자기 `demo/`) · `@cvprun/labeling-timeseries` 와 그 공개 진입점 · npm 패키지 |
| `e2e-tests/` | Playwright 와 Node 내장 모듈                                                       |

ESLint `no-restricted-imports` 가 편집 중에 알리고, `src/boundary.test.ts` 가 동적 `import()` · `new URL()` ·
`vi.mock()` 의 경로까지 본다. 데모는 패키지 이름으로만 라이브러리를 가져오므로 공개 진입점에 없는 것은 쓰지
못한다. 개발 · 빌드에서는 `scripts/package-info.mjs` 의 별칭이 패키지 이름을 `src/` 로 잇는다.

## 덩어리

첫 화면(빈 화면)은 React(~220 kB) · 선택 상자(~90 kB) · 데모 코드(~185 kB)를 받는다. 편집기 화면(~180 kB)과 시계열 lib
은 처음 샘플을 열 때 받는다. 위 띠의 언어 · 테마 선택 상자(Radix Select)가 들어오며 한 덩어리가 Vite 의 500 kB 경고에
닿을 만큼 커져(~495 kB), `package.json` 의 `config.demoChunks` 로 선택 상자(`select`: `@radix-ui/react-select` ·
`@radix-ui/react-popper` · `@floating-ui`)를 뗀다. 덩어리를 하나라도 떼면 React 도 따로
떨어진다(`scripts/package-info.mjs`). 첫 화면이 받는 양은 그대로다. `vite.config.ts` 는 세 저장소에서 같은 파일이고, 2D
· 3D 는 이 값으로 캔버스 라이브러리를 떼어 낸다.

## 부수 효과

루트 `package.json` 의 `"sideEffects": ["**/*.css"]` 는 라이브러리 소비자를 위한 값이다. 데모 파일까지
부수 효과가 없다고 읽히면 데모 빌드가 비어 버리므로 `demo/package.json` 이 `"sideEffects": true` 로 덮는다.

## 헤더

`public/_headers` 가 Cloudflare Pages 의 응답 헤더(CSP 등)다. `./dev` 는 이 파일을 쓰지 않으므로 E2E 는
`npm run preview`(`wrangler pages dev dist`)로 띄운 결과를 본다.
