# Agent Guide

## Architecture (Screaming Architecture)

Organize code by feature/domain first, then by technical role inside each feature.

```text
src/
  app/                    # Composition root: main.tsx, App.tsx, app-level hooks/components/styles
  features/
    files/                # Directory browsing, file list, pagination, selection
    actions/              # Bulk actions, forms, preview, action store, file name utilities
    history/              # Undo/redo stacks and history sidebar
  shared/
    ipc/contract.ts       # IPC channel names and shared IPC result types
    lib/                  # Generic reusable hooks (click outside, resizable sidebar)
    ui/                   # Generic reusable UI components (RangeSlider)
    types.ts              # Shared domain types (FileEntry, RenameOperation)
electron/
  main/index.ts           # Electron main process entry and IPC handlers
  main/security.ts        # Path/URL validation helpers (unit tested)
  main/file-operations.ts # Bulk file operation executors (integration tested)
  preload/index.ts        # contextBridge preload entry
  electron-env.d.ts       # Global renderer typings
tests/
  integration/main/       # Main process + real temp filesystem integration tests
  integration/ui/         # React UI integration tests with mocked window.mfm (jsdom)
  e2e/                    # Playwright Electron end-to-end tests
```

## Dependency Rules

- `app` may import `features` and `shared`.
- A feature may import `shared`, and other features only through their public `index.ts`.
- `shared` must not import `app`, `features`, or Electron runtime modules.
- Renderer code must not import `electron/main/**` or `electron/preload/**`.
- Electron main/preload may import pure types and constants from `src/shared/**`.
- Use `IPC_CHANNELS` from `src/shared/ipc/contract.ts`; never hardcode IPC channel strings.
- Renderer code must only call the typed `window.mfm` bridge defined by `MfmApi`; do not expose or use raw `ipcRenderer` in the renderer.
- Keep feature internals private; add exports to the feature `index.ts` only when another module needs them.
- Co-locate unit tests next to the module under test (`*.test.ts`).

## Commands

```sh
npm ci --ignore-scripts
npm run dev
npm run lint
npm run typecheck
npm run test:unit
npm run test:integration
npm test
npm run build:app
npm run test:e2e
npm run build -- --publish never
```

## Conventions

- Prefer small, focused modules and explicit TypeScript types; avoid `any`.
- Validate IPC inputs and filesystem paths in `electron/main/security.ts`.
- Keep accessibility/security behavior unchanged during structural refactors.
- After any refactor, run `lint`, `typecheck`, `test`, and `build`.
