# 02 — KalamReader System Architecture

## Architectural summary

KalamReader is a Mac desktop application with a local Python engine.

```txt
Tauri desktop shell
  ↓
React + TypeScript frontend
  ↓
FastAPI Python sidecar
  ↓
Document parsing + filtering + TTS
  ↓
SQLite + local filesystem cache
```

## Why this architecture

### Tauri

Tauri gives us a lightweight Mac desktop shell without the heavy Electron footprint. The frontend can still be built with React/Vite/TypeScript.

### React

React gives us fast iteration for:

- reader view,
- sentence highlighting,
- playback controls,
- side panels,
- document library,
- filter toggles,
- margin UI.

### Python FastAPI

Python is the correct home for:

- Chatterbox TTS,
- Docling,
- PyMuPDF,
- OCR libraries,
- audio generation,
- document parsing,
- local AI/ML tools.

Trying to force this into TypeScript would slow the project down.

### SQLite

SQLite is ideal because:

- local-first,
- simple,
- reliable,
- no server setup,
- easy backup,
- perfect for one-user desktop app.

### Local filesystem

Large artifacts should not live directly inside SQLite:

- original documents,
- rendered page images,
- extracted JSON,
- generated audio files,
- reference voice clips,
- model files.

SQLite stores metadata and paths.

## High-level component diagram

```txt
┌──────────────────────────────────────────────┐
│                KalamReader.app               │
│          Tauri + React + TypeScript           │
└─────────────────────┬────────────────────────┘
                      │ HTTP / local IPC
                      ▼
┌──────────────────────────────────────────────┐
│              Python FastAPI Engine            │
│                                              │
│  ┌────────────────────────────────────────┐  │
│  │ Document Import Service                 │  │
│  └────────────────────────────────────────┘  │
│  ┌────────────────────────────────────────┐  │
│  │ Parser Service                          │  │
│  │ - PyMuPDF fast path                     │  │
│  │ - Docling primary parser                │  │
│  │ - optional Marker/Surya adapter         │  │
│  └────────────────────────────────────────┘  │
│  ┌────────────────────────────────────────┐  │
│  │ Reading Stream Service                  │  │
│  │ - filters                               │  │
│  │ - margins                               │  │
│  │ - header/footer detection               │  │
│  │ - sentence segmentation                 │  │
│  └────────────────────────────────────────┘  │
│  ┌────────────────────────────────────────┐  │
│  │ Chatterbox TTS Service                  │  │
│  │ - segment generation                    │  │
│  │ - cache lookup                          │  │
│  │ - voice profiles                        │  │
│  └────────────────────────────────────────┘  │
│  ┌────────────────────────────────────────┐  │
│  │ Progress + Playback Metadata Service    │  │
│  └────────────────────────────────────────┘  │
└─────────────────────┬────────────────────────┘
                      ▼
┌──────────────────────────────────────────────┐
│                 Local Storage                │
│                                              │
│  SQLite database                             │
│  documents/original                          │
│  documents/rendered_pages                    │
│  documents/extracted_json                    │
│  audio_cache                                 │
│  voices/reference_clips                      │
│  models                                      │
│  logs                                        │
└──────────────────────────────────────────────┘
```

## Local app data directory

On macOS, use:

```txt
~/Library/Application Support/KalamReader/
```

Suggested structure:

```txt
KalamReader/
  database.sqlite
  documents/
    original/
    rendered_pages/
    extracted_json/
  audio_cache/
    chatterbox/
  voices/
    reference_clips/
  models/
    chatterbox/
    docling/
  logs/
    app.log
    parser.log
    tts.log
```

## Process model

During development:

```txt
Terminal 1:
  cd engine
  uvicorn api.main:app --reload --port 8765

Terminal 2:
  cd apps/desktop
  npm run dev
```

Later packaged app:

```txt
Tauri app launches.
Tauri starts Python FastAPI sidecar.
Frontend communicates with localhost or Tauri IPC.
Python engine performs parsing/TTS.
```

## Core backend modules

```txt
engine/
  api/
    main.py
    routes/
      documents.py
      segments.py
      tts.py
      settings.py
      progress.py
  db/
    models.py
    session.py
    migrations/
  document_parser/
    router.py
    pymupdf_parser.py
    docling_parser.py
    marker_adapter.py
    schemas.py
  filters/
    margin_filter.py
    text_filters.py
    layout_filters.py
    header_footer.py
    pronunciation.py
  segmentation/
    sentence_splitter.py
    language_detect.py
  tts/
    chatterbox_service.py
    cache.py
    voice_profiles.py
  storage/
    paths.py
    file_registry.py
  jobs/
    queue.py
    background.py
```

## Core frontend modules

```txt
apps/desktop/src/
  app/
    App.tsx
    routes.tsx
  components/
    LibrarySidebar.tsx
    ReaderView.tsx
    Sentence.tsx
    PlaybackBar.tsx
    FilterPanel.tsx
    MarginPanel.tsx
    VoicePanel.tsx
  state/
    documentStore.ts
    playerStore.ts
    settingsStore.ts
  api/
    client.ts
    documents.ts
    tts.ts
    progress.ts
  types/
    document.ts
    segment.ts
    player.ts
```

## Internal contract

The backend owns:

- parsing,
- OCR,
- filters,
- segmentation,
- TTS,
- cache,
- database.

The frontend owns:

- display,
- user controls,
- playback UI,
- current active segment,
- scroll behavior,
- requesting audio,
- sending progress updates.

The frontend must not perform heavy document parsing.

## Communication pattern

Prefer local HTTP API first because it is easy to debug:

```txt
GET  http://127.0.0.1:8765/health
POST http://127.0.0.1:8765/documents/import
GET  http://127.0.0.1:8765/documents
GET  http://127.0.0.1:8765/documents/{id}/segments
POST http://127.0.0.1:8765/tts/segment/{segment_id}
GET  http://127.0.0.1:8765/audio/{audio_id}
```

Tauri IPC can be introduced later if needed.

## Key architectural rule

No component should bypass the central pipeline:

```txt
Original Document
  → Structured Blocks
  → Filtered Reading Stream
  → Segments
  → Audio Cache
  → Playback Sync
```

If any agent writes code that sends arbitrary raw PDF text directly to TTS, reject it.

## Architecture phases

### Phase 0

Prove Chatterbox, Docling/PyMuPDF, and sentence highlighting independently.

### Phase 1

Build local web/dev MVP.

### Phase 2

Wrap stable MVP in Tauri Mac desktop app.

### Phase 3

Add advanced OCR/layout correction and Arabic mode.

## Dependency strategy

Keep dependencies isolated:

- OCR/parsing dependencies in `document_parser`.
- TTS dependencies in `tts`.
- UI dependencies in frontend.
- Database dependencies in `db`.

Avoid global utility dumping grounds.

## Performance principles

1. Parse documents in background.
2. Generate TTS lazily, segment by segment.
3. Prebuffer next few segments.
4. Cache generated audio forever unless text/settings change.
5. Keep model loading warm.
6. Do not block the UI thread.
7. Expose parsing/TTS status to frontend.

## Error handling principles

Every major job should have status:

```txt
pending
running
complete
failed
cancelled
```

Every failure should store:

- error code,
- human-readable message,
- stack trace in logs,
- recoverable suggestion if possible.

## Privacy principles

By default:

- do not upload documents,
- do not upload extracted text,
- do not use cloud TTS,
- do not send telemetry,
- do not store user content outside the local app directory.

Cloud features may be optional later, but local-first is the identity.
