# cvp-labeling-timeseries

[한국어](README.ko.md)

A time-series labeling editor for React, published as
[`@cvprun/labeling-timeseries`](https://www.npmjs.com/package/@cvprun/labeling-timeseries), and a
server-less demo app built on it. Drop CSV, Parquet or JSON Lines files into the demo and label
ranges, events and fixed-size windows in your browser. Files never leave your device.

## Demo app

```sh
./npm ci
./dev            # http://localhost:48911
```

- **Files**: CSV, TSV, Parquet, JSON Lines (`.jsonl`, `.ndjson`). Drop them anywhere in the window
  (folders too) or use **Add files**. Columns are profiled automatically: the time column, an optional
  series id column (one sample per series) and the numeric channels. Without a time column, the row
  number is used as time.
- **Samples**: with nothing loaded, pick a bundled sample (UCI Occupancy Detection, UCI Appliances Energy and UCI Air Quality) to start right away; samples that come with labels open with them.
- **Classes**: open **Classes** (or the link the editor shows when there are none) to add, rename,
  recolor and delete classes. Keys 1–9 pick a class in the editor.
- **Memory only**: everything lives in the tab. Reloading or closing it loses the work, and the
  browser asks first while there is unexported work.
- **Export and resume**: **Export all** downloads `cvp.json` (the CVP format of
  [labeling.cvp.run](https://labeling.cvp.run), plus `track_id`). Drop it again together with the
  source files to pick up where you left off. Samples are matched by name (`<series id>.parquet`).

The demo app hides features that need a server: issues and comments, tags and the sample status.

## Library

```sh
npm i @cvprun/labeling-timeseries react react-dom i18next react-i18next sonner
```

The editor reads and writes nothing by itself. You implement a **host port**, a module-level object
of hooks, and hand it to `EditorHostProvider`. See [docs/guides/host-port.md](docs/guides/host-port.md)
for every item; [`demo/host/host.ts`](demo/host/host.ts) is a complete in-memory example.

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

// 1. Register the editor strings (namespace `editorTs`, ko and en).
void i18n.use(initReactI18next).init({
  lng: 'en',
  resources: {
    en: {[editorTsI18n.ns]: editorTsI18n.resources.en},
    ko: {[editorTsI18n.ns]: editorTsI18n.resources.ko},
  },
});

// 2. Implement the host port once, as a module constant (see docs/guides/host-port.md).
const HOST: TimeSeriesEditorHost = createMyHost();

// 3. Render the editor in a box with a height.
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

**CSS**, two ways:

- Without Tailwind: import the compiled `@cvprun/labeling-timeseries/style.css`.
- With Tailwind v4: import `@cvprun/labeling-timeseries/theme.css` from your own CSS and add
  `@source "../node_modules/@cvprun/labeling-timeseries/dist-lib";` so the editor's classes are
  generated once, together with yours.

Dark mode follows `<html class="dark">`. The library imports `uplot/dist/uPlot.min.css`, so use a
bundler that handles CSS imports (Vite, webpack, …). Read-only charts are in
`@cvprun/labeling-timeseries/charts`.

## Repository layout

| Path           | What                                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/`         | The npm library. Built to `dist-lib/` by `npm run build:lib`                                                                                            |
| `demo/`        | The demo app. Built to `dist/` by `npm run build`                                                                                                       |
| `e2e-tests/`   | Playwright tests against the built demo app (`files/` holds the test files)                                                                             |
| `docs/guides/` | [Host port](docs/guides/host-port.md) · [Demo app](docs/guides/demo-app.md) · [Publishing](docs/guides/publishing.md) · [Origin](docs/guides/origin.md) |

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
| `npm run storybook:dev` | Storybook for the library components (port 6011)                     |
| `./check-all.sh`        | Everything above, in CI order                                        |

The `./node`, `./npm` and `./npx` wrappers install the pinned Node.js version (`.node-version`) into
the repository on first use.

## Deploying the demo app

The demo app is a static site. On Cloudflare Pages, connect this repository with the `React (Vite)`
preset:

| Setting                | Value           |
| ---------------------- | --------------- |
| Build command          | `npm run build` |
| Build output directory | `dist`          |
| Node.js version        | `.node-version` |

Response headers (Content Security Policy and others) come from `public/_headers`.

## Publishing

Push a version tag (`0.1.0`, no `v`) that matches `version` in `package.json`; `.github/workflows/publish.yml` checks
everything and publishes to npm with Trusted Publishing. See
[docs/guides/publishing.md](docs/guides/publishing.md).

## License

[MIT](LICENSE). The sample data in `public/samples/` keeps the license of its source; see
[public/samples/LICENSES.md](public/samples/LICENSES.md).
