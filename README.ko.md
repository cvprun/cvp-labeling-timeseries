# cvp-labeling-timeseries

[English](README.md)

React 용 시계열 라벨링 편집기
[`@cvprun/labeling-timeseries`](https://www.npmjs.com/package/@cvprun/labeling-timeseries)와, 그것으로 만든 서버
없는 데모 앱이다. 데모에 CSV · Parquet · JSON Lines 파일을 끌어다 놓으면 브라우저 안에서 구간 · 사건 · 일정 길이
창을 라벨링한다. 파일은 기기 밖으로 나가지 않는다.

## 데모 앱

```sh
./npm ci
./dev            # http://localhost:48911
```

- **파일**: CSV · TSV · Parquet · JSON Lines(`.jsonl` · `.ndjson`). 창 어디에나 놓거나(폴더도 된다) **파일 추가**
  로 고른다. 열은 자동으로 살핀다: 시간 열, 있으면 시리즈 id 열(시리즈마다 샘플 하나), 숫자 채널. 시간 열이 없으면
  행 번호를 시간으로 쓴다
- **샘플**: 아무것도 놓지 않았으면 함께 든 샘플(UCI Occupancy Detection · UCI Appliances Energy · UCI Air Quality)을 골라 바로 시작한다. 원본에 라벨이 있으면 라벨도 함께 붙는다
- **클래스**: **클래스**(또는 클래스가 없을 때 편집기가 보이는 안내)로 더하기 · 이름 고치기 · 색 바꾸기 · 지우기를
  한다. 편집기에서 숫자 키 1 ~ 9 로 고른다
- **메모리만**: 작업은 탭 안에만 있다. 새로 고치거나 닫으면 사라지고, 내보내지 않은 작업이 있으면 브라우저가 먼저
  묻는다
- **내보내기와 이어하기**: **모두 내보내기** 가 `cvp.json`([labeling.cvp.run](https://labeling.cvp.run) 의 CVP
  꼴에 `track_id` 를 더한 것)을 내려받는다. 원본 파일과 함께 다시 놓으면 이어서 작업한다. 샘플은 이름
  (`<시리즈 id>.parquet`)으로 맞춘다

데모 앱은 서버가 필요한 기능(이슈 · 코멘트, 태그, 샘플 작업 상태)을 숨긴다.

## 라이브러리

```sh
npm i @cvprun/labeling-timeseries react react-dom i18next react-i18next sonner
```

편집기는 스스로 아무것도 읽거나 쓰지 않는다. 훅을 모은 모듈 상수인 **host 포트**를 구현해 `EditorHostProvider` 에
준다. 항목은 [docs/guides/host-port.md](docs/guides/host-port.md) 에, 메모리로 구현한 온전한 예는
[`demo/host/host.ts`](demo/host/host.ts) 에 있다.

```tsx
import {useState} from 'react';

import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import {Toaster} from 'sonner';

import {
  EditorHostProvider,
  TimeSeriesEditor,
  editorTsI18n,
  type TimeSeriesEditorHost,
  type TimeSeriesEditorMode,
} from '@cvprun/labeling-timeseries';
import '@cvprun/labeling-timeseries/style.css';

// 1. 편집기 문구를 등록한다(네임스페이스 `editorTs`, ko · en).
void i18n.use(initReactI18next).init({
  lng: 'en',
  resources: {
    en: {[editorTsI18n.ns]: editorTsI18n.resources.en},
    ko: {[editorTsI18n.ns]: editorTsI18n.resources.ko},
  },
});

// 2. host 포트를 모듈 상수로 한 번 구현한다(docs/guides/host-port.md).
const HOST: TimeSeriesEditorHost = createMyHost();

// 3. 높이가 있는 상자 안에 편집기를 그린다.
export function Labeling({
  sampleId,
  onOpenSample,
}: {
  sampleId: string;
  onOpenSample: (sampleId: string) => void;
}) {
  const [mode, setMode] = useState<TimeSeriesEditorMode>('ranges');
  return (
    <div style={{height: '100vh', display: 'flex', flexDirection: 'column'}}>
      <EditorHostProvider host={HOST}>
        <TimeSeriesEditor
          sampleId={sampleId}
          datasetId="my-dataset"
          mode={mode}
          onModeChange={setMode}
          onOpenSample={onOpenSample}
        />
      </EditorHostProvider>
      <Toaster />
    </div>
  );
}
```

**CSS** 는 두 길이 있다.

- Tailwind 를 쓰지 않으면 컴파일한 `@cvprun/labeling-timeseries/style.css` 를 가져온다
- Tailwind v4 를 쓰면 자기 CSS 에서 `@cvprun/labeling-timeseries/theme.css` 를 가져오고
  `@source "../node_modules/@cvprun/labeling-timeseries/dist-lib";` 를 더한다. 편집기의 클래스가 자기 것과 함께
  한 번만 만들어진다

어두운 화면은 `<html class="dark">` 를 따른다. 라이브러리가 `uplot/dist/uPlot.min.css` 를 가져오므로 CSS import 를
다루는 번들러(Vite · webpack 등)를 쓴다. 읽기 전용 차트는 `@cvprun/labeling-timeseries/charts` 에 있다.

## 저장소 구조

| 경로           | 내용                                                                                                                                                |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/`         | npm 라이브러리. `npm run build:lib` 가 `dist-lib/` 로 만든다                                                                                        |
| `demo/`        | 데모 앱. `npm run build` 가 `dist/` 로 만든다                                                                                                       |
| `e2e-tests/`   | 빌드한 데모 앱의 Playwright 시험(`files/` 에 시험 파일)                                                                                             |
| `docs/guides/` | [host 포트](docs/guides/host-port.md) · [데모 앱](docs/guides/demo-app.md) · [게시](docs/guides/publishing.md) · [이식 기준](docs/guides/origin.md) |

## 스크립트

| 스크립트                | 내용                                                        |
| ----------------------- | ----------------------------------------------------------- |
| `npm run dev`           | 데모 앱 개발 서버(포트 48911)                               |
| `npm run build`         | 타입 검사와 데모 앱 빌드(`dist/`)                           |
| `npm run build:lib`     | 라이브러리 빌드(`dist-lib/`: ESM · 타입 선언 · CSS)         |
| `npm run preview`       | `dist/` 를 `wrangler pages dev` 로 띄운다(배포와 같은 헤더) |
| `npm test`              | 단위 시험(Vitest)                                           |
| `npm run e2e`           | `dist/` 의 E2E 시험(Playwright, Chromium)                   |
| `npm run pack:check`    | 라이브러리를 빌드하고 npm 패키지를 점검한다                 |
| `npm run storybook:dev` | 라이브러리 부품의 Storybook(포트 6011)                      |
| `./check-all.sh`        | 위 전부를 CI 와 같은 순서로                                 |

`./node` · `./npm` · `./npx` 래퍼는 처음 쓸 때 고정한 Node.js 버전(`.node-version`)을 저장소 안에 설치한다.

## 데모 앱 배포

데모 앱은 정적 사이트다. Cloudflare Pages 에서 이 저장소를 `React (Vite)` 프리셋으로 잇는다.

| 설정         | 값              |
| ------------ | --------------- |
| 빌드 명령    | `npm run build` |
| 출력 폴더    | `dist`          |
| Node.js 버전 | `.node-version` |

응답 헤더(Content Security Policy 등)는 `public/_headers` 에 있다.

## 게시

`package.json` 의 `version` 과 같은 태그(`0.1.0` 처럼 `v` 없이)를 밀면 `.github/workflows/publish.yml` 이 모두 점검한 뒤 Trusted
Publishing 으로 npm 에 게시한다. [docs/guides/publishing.md](docs/guides/publishing.md) 를 본다.

## 라이선스

[MIT](LICENSE). `public/samples/` 의 샘플 데이터는 원본의 라이선스를 따른다
([public/samples/LICENSES.md](public/samples/LICENSES.md)).
