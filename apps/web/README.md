# apps/web/

The frontend for **Zayn** — a React + TypeScript + Vite reading app, runnable
either in the browser or as a native Mac desktop window via Tauri.

> The app is **Zayn** — also the name of the narrator voice. The brand logo
> lives at `src/assets/zayn-logo.png`. Note: the on-disk repository folder may
> still be named `kalam-reader` (Zayn's original name); the recommended path
> is `/Users/salim/zayn` — see the repo-root README to rename it.

It is a calm, three-panel reader: a document library on the left, a parchment
reading surface in the centre, and voice / filter / reading-settings panels on
the right, with a playback bar along the bottom.

## Prerequisites

The frontend talks to the local FastAPI backend, so start the backend first.
From the repo root:

```
python3.11 -m engine.api.main
```

The backend serves on `http://127.0.0.1:8765`.

## Run in the browser (dev)

```
cd apps/web
npm install
npm run dev
```

Then open **http://localhost:5173**.

## Run as a desktop app (dev)

Zayn can open in a native Mac window via Tauri — and it **auto-launches
the Python backend** for you:

```
cd apps/web
npm run tauri:dev
```

`npm run tauri:dev` starts the Vite dev server, opens Zayn in a desktop
window, and starts the Python backend automatically if it is not already
running. The sidebar shows "Starting backend…", then "Connected". First run
compiles the Rust shell and takes a few minutes; later runs are fast. Requires
the Rust toolchain (`rustc` / `cargo`) and Xcode command-line tools.

Backend lifecycle in desktop mode:

- If a backend is already running on `127.0.0.1:8765`, the app uses it and does
  **not** start a second one.
- If the app started the backend, it stops it again when the app exits. A
  backend you started yourself is left running.
- The backend is launched as `python3.11 -m engine.api.main` from the repo
  root, which the app finds automatically (it walks up to the folder
  containing `engine/api/main.py`). If detection ever fails, set the repo path
  explicitly: `ZAYN_ROOT=/path/to/zayn npm run tauri:dev`.

You can still run the backend manually if you prefer (e.g. for browser dev):

```
python3.11 -m engine.api.main
```

## Build

```
cd apps/web
npm run build          # frontend: tsc type-check + vite build
npm run tauri:build    # desktop: build the Tauri app (Rust release build)
```

## What it does

- Checks backend health on load and shows a connection status.
- Lists imported documents and imports PDFs (`POST /documents/import`).
- Renders a document's segments as a clean reading stream (pages → blocks →
  sentences).
- Plays segment-level Zayn TTS with play/pause, next/previous, speed control,
  auto-advance, active-sentence highlighting, and upcoming-segment preloading.
- Reading Area margin crop and basic text/layout filters in the right panel.
- Document Intelligence panel for extraction audits and recommendations.
- Global Settings modal allowing UI configuration of LLM providers, Docling worker paths, and Obsidian export paths without needing raw environment variables in the shell.
- "Ask Zayn" assistant panel for document-aware chat (explain, summarize, study questions). It now uses lexical full-text retrieval behind the scenes for asking questions.
- Study Artifacts panel to generate structured, Obsidian-ready Markdown exports (Study Guides, Flashcards, Key Terms, Checklists).
- Workspace persistence: notes, highlights, and reading progress are saved across sessions.
- In-document search using SQLite FTS5.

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
    usePlayback.ts    segment playback + preloading hook
    styles.css        the whole visual system
    types.ts          types mirroring backend responses
    format.ts         small presentation helpers
    api/client.ts     typed backend client (all fetch calls go here)
    components/       Sidebar, ReaderView, SettingsPanel, PlaybackBar
  src-tauri/          Tauri v2 desktop wrapper (Rust)
    Cargo.toml
    tauri.conf.json
    build.rs
    src/main.rs
    capabilities/default.json
    icons/
```

State is intentionally simple — `useState` / `useEffect` in `App.tsx` and the
`usePlayback` hook, with no state-management library.

## Desktop mode notes

- The desktop window loads the exact same React frontend; in dev it is served
  from the Vite dev server (`http://localhost:5173`).
- The frontend still calls the backend at `http://127.0.0.1:8765`. No Rust
  proxy is needed: in Tauri dev the page origin is `http://localhost:5173`,
  which the backend's CORS configuration already allows.

## Not implemented yet (by design)

- The backend auto-launches in dev, but it is not yet **bundled** as a
  production Tauri sidecar — it still needs a local Python 3.11 environment
  with the project dependencies installed.
- No final `.dmg` packaging, no OCR, no Docling, no auth.
