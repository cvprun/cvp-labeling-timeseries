# 게시

## 빌드

`npm run build:lib`(`scripts/build-lib.mjs`)가 `dist-lib/` 를 만든다.

1. JS: vite lib 모드(`vite.lib.config.ts`). 진입점은 `package.json` 의 `exports` 를 따르고(`"./x"` → `src/x.ts`),
   `dependencies` · `peerDependencies` 는 묶지 않는다
2. 타입 선언: `tsc -p tsconfig.lib.json`. 선언 파일의 `@/…` 별칭을 상대 경로로 바꾼다
3. CSS: `style.css`(Tailwind CLI 로 컴파일, Tailwind 를 쓰지 않는 소비자용) · `theme.css`(Tailwind v4 원본,
   Tailwind 를 쓰는 소비자가 자기 CSS 에서 가져온다)

## 점검

`npm run pack:check`(`scripts/pack-check.mjs`)는 라이브러리를 새로 빌드한 뒤 publint · attw, tarball 목록,
가져오는 패키지가 모두 의존성에 적혀 있는지, tarball 을 풀어 둔 최소 프로젝트의 `tsc` · `vite build` 를 본다.

## 게시

`v*` 태그를 밀면 `.github/workflows/publish.yml` 이 점검 뒤 `npm publish` 한다. 인증은 npm 의 Trusted
Publishing(OIDC)이다. 태그와 `package.json` 의 `version` 이 다르면 실패한다.
