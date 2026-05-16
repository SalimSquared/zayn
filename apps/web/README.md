# apps/web/

The KalamReader frontend — a React + TypeScript + Vite reading app.

It is a calm, three-panel desktop-style reader: a document library on the left,
a parchment reading surface in the centre, and preview panels for voice,
filters, and reading settings on the right.

## Prerequisites

The frontend talks to the local FastAPI backend, so run the backend first.

From the repo root:

```
python3.11 -m engine.api.main
```

The backend serves on `http://127.0.0.1:8765`.

## Run the frontend

```
cd apps/web
npm install
npm run dev
```

Then open **http://localhost:5173**.

## Build

```
cd apps/web
npm run build
```

`npm run build` runs `tsc` (type-check) then `vite build`.

## What it does

- Checks backend health on load (`GET /health`) and shows a connection status.
- Lists imported documents (`GET /documents`) in the left library.
- Imports a PDF via `POST /documents/import` (multipart field `file`).
- Loads a document's segments (`GET /documents/{id}/segments`) and renders them
  as a clean reading stream grouped by page and block.
- Lets you click a sentence to mark it active.

## Structure

```
apps/web/
  index.html
  vite.config.ts
  tsconfig.json
  package.json
  src/
    main.tsx          app entry
    App.tsx           layout + state (plain useState/useEffect)
    styles.css        the whole visual system
    types.ts          types mirroring backend responses
    format.ts         small presentation helpers
    api/client.ts     typed backend client (all fetch calls go here)
    components/
      Sidebar.tsx      library + import + backend status
      ReaderView.tsx   reading surface
      SettingsPanel.tsx voice / filters / settings previews
      PlaybackBar.tsx  disabled playback controls
```

State is intentionally simple — `useState` / `useEffect` in `App.tsx`, no
state-management library.

## Not implemented yet (by design)

- TTS playback and Chatterbox — the bottom playback bar is a disabled preview.
- The right-hand Voice / Filters / Reading Settings panels are visual previews.
- No OCR, no Docling, no Tauri packaging, no auth.
