<p align="center">
  <img src="assets/mfm-icon.ico" width="128" alt="Multiple File Manager Icon">
</p>
<h1 align="center">Multiple File Manager</h1>

A desktop application built with Electron, Vite, React, and TypeScript, designed to simplify bulk file operations. This application provides an intuitive interface to rename, delete, and manage multiple files at once based on various patterns and criteria.

![Multiple File Manager Preview](assets/mfm.png)

## Features

- **Bulk Rename:** Apply prefixes, suffixes, find-and-replace, and more to multiple files.
- **Pattern Matching:** Select files based on regular expressions or simple text matching.
- **Operation History:** View a log of all rename operations performed.
- **Cross-Platform:** Runs on Windows, macOS, and Linux.

## Tech Stack

- Electron 45
- React 19 with Zustand for state management
- Vite 8 and TypeScript 6
- Tailwind CSS 4
- electron-builder 26

## Requirements

- Node.js `>=22.13.0` (LTS 24 is recommended, see `.nvmrc`)
- npm

## Development

```sh
npm ci
npm run dev
```

## Scripts

- `npm run dev` — start the Vite dev server and Electron in development mode
- `npm run lint` — run ESLint
- `npm run typecheck` — run TypeScript type checking
- `npm run test:unit` — run fast unit tests
- `npm run test:integration` — run main-process and UI integration tests
- `npm test` — run unit + integration tests with coverage for SonarCloud
- `npm run build:app` — build renderer/main/preload without packaging
- `npm run test:e2e` — run Playwright Electron E2E tests (requires `build:app` first)
- `npm run coverage:e2e` — convert raw E2E coverage collected with `MFM_E2E_COVERAGE=1` into `coverage-e2e/lcov.info`
- `npm run build` — typecheck, build renderer/main/preload, and package the app with electron-builder