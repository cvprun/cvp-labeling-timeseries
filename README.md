# cvp-labeling-timeseries

[한국어](README.ko.md)

A time-series labeling editor for React, published as
[`@cvprun/labeling-timeseries`](https://www.npmjs.com/package/@cvprun/labeling-timeseries), and a
server-less demo app that uses it. Drop a CSV, Parquet or JSON Lines file into the demo and label
ranges and events in your browser. Files never leave your device.

> Status: under construction. The editor is being moved here from
> [labeling.cvp.run](https://labeling.cvp.run).

## Repository layout

| Path           | What                                                                          |
| -------------- | ----------------------------------------------------------------------------- |
| `src/`         | The npm library. Built to `dist-lib/` by `npm run build:lib`                  |
| `demo/`        | The demo app. Built to `dist/` by `npm run build`                             |
| `e2e-tests/`   | Playwright tests against the built demo app                                   |
| `docs/guides/` | [Demo app](docs/guides/demo-app.md) · [Publishing](docs/guides/publishing.md) |

## Scripts

| Script                  | What                                                                 |
| ----------------------- | -------------------------------------------------------------------- |
| `npm run dev`           | Demo app dev server (port 48911)                                     |
| `npm run build`         | Type check and build the demo app to `dist/`                         |
| `npm run build:lib`     | Build the library to `dist-lib/` (ESM, type declarations, CSS)       |
| `npm run preview`       | Serve `dist/` with `wrangler pages dev` (same headers as production) |
| `npm test`              | Unit tests (Vitest)                                                  |
| `npm run e2e`           | End-to-end tests (Playwright, Chromium) against `dist/`              |
| `npm run pack:check`    | Build the library and check the npm package                          |
| `npm run storybook:dev` | Storybook for the library components                                 |
| `./check-all.sh`        | Everything above, in CI order                                        |

The `./node`, `./npm` and `./npx` wrappers install the pinned Node.js version (`.node-version`) into the
repository on first use.

## Deploying the demo app

The demo app is a static site. On Cloudflare Pages, connect this repository with the
`React (Vite)` preset: build command `npm run build`, output directory `dist`. Node.js is read from
`.node-version`. Response headers come from `public/_headers`.

## License

[MIT](LICENSE)
