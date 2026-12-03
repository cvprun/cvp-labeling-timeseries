# cvp-labeling-timeseries

[English](README.md)

React 용 시계열 라벨링 편집기
[`@cvprun/labeling-timeseries`](https://www.npmjs.com/package/@cvprun/labeling-timeseries)와, 그것을 쓰는
서버 없는 데모 앱이다. 데모에 CSV · Parquet · JSON Lines 파일을 끌어다 놓으면 브라우저 안에서 구간과 사건을
라벨링한다. 파일은 기기 밖으로 나가지 않는다.

> 상태: 만드는 중. 편집기를 [labeling.cvp.run](https://labeling.cvp.run) 에서 옮기고 있다.

## 저장소 구조

| 경로           | 내용                                                                   |
| -------------- | ---------------------------------------------------------------------- |
| `src/`         | npm 라이브러리. `npm run build:lib` 가 `dist-lib/` 로 만든다           |
| `demo/`        | 데모 앱. `npm run build` 가 `dist/` 로 만든다                          |
| `e2e-tests/`   | 빌드한 데모 앱의 Playwright 시험                                       |
| `docs/guides/` | [데모 앱](docs/guides/demo-app.md) · [게시](docs/guides/publishing.md) |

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
| `npm run storybook:dev` | 라이브러리 부품의 Storybook                                 |
| `./check-all.sh`        | 위 전부를 CI 와 같은 순서로                                 |

`./node` · `./npm` · `./npx` 래퍼는 처음 쓸 때 고정한 Node.js 버전(`.node-version`)을 저장소 안에 설치한다.

## 데모 앱 배포

데모 앱은 정적 사이트다. Cloudflare Pages 에서 이 저장소를 `React (Vite)` 프리셋으로 잇는다: 빌드 명령
`npm run build`, 출력 폴더 `dist`. Node.js 버전은 `.node-version` 을 읽는다. 응답 헤더는 `public/_headers` 에
있다.

## 라이선스

[MIT](LICENSE)
