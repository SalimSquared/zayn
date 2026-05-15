# 06 — KalamReader Agent Workflow

## Purpose

This document tells Cursor agents how to work on KalamReader without creating chaos.

Agents should read the documentation first, then work within their assigned area.

## Primary instruction

Do not improvise a different architecture.

The chosen architecture is:

```txt
Tauri + React frontend
Python FastAPI sidecar
SQLite database
PyMuPDF + Docling document parser
Chatterbox TTS
local filesystem cache
```

Any deviation must be justified in a written `DECISION_LOG.md` entry.

## Non-negotiable pipeline

All code must respect:

```txt
Original document
  → structured pages/blocks
  → filtered reading stream
  → sentence segments
  → TTS cache
  → playback sync
```

Do not send raw PDF text directly to TTS unless writing a tiny isolated experiment.

## Agent roles

### Architect Agent

Responsibilities:

- maintain architecture consistency,
- update docs when decisions change,
- review folder structure,
- prevent overengineering,
- protect local-first principle.

Files:

```txt
docs/
README.md
DECISION_LOG.md
```

### Backend Agent

Responsibilities:

- FastAPI routes,
- SQLite models,
- file storage,
- document import,
- job system,
- TTS endpoints.

Files:

```txt
engine/api/
engine/db/
engine/storage/
engine/jobs/
```

### Document/OCR Agent

Responsibilities:

- PyMuPDF parser,
- Docling parser,
- canonical block schema,
- page/block extraction,
- layout classification,
- margin filtering,
- OCR quality scoring.

Files:

```txt
engine/document_parser/
engine/filters/
engine/segmentation/
tests/fixtures/
```

### TTS Agent

Responsibilities:

- Chatterbox integration,
- model loading,
- segment generation,
- audio cache,
- voice profiles,
- audio duration metadata.

Files:

```txt
engine/tts/
engine/storage/audio_cache
```

### Frontend Agent

Responsibilities:

- React reader UI,
- library sidebar,
- playback bar,
- filters panel,
- state stores,
- API client,
- sentence highlighting.

Files:

```txt
apps/desktop/src/
```

### QA/Test Agent

Responsibilities:

- test fixtures,
- integration tests,
- parser tests,
- TTS cache tests,
- API smoke tests,
- frontend manual checklist.

Files:

```txt
tests/
docs/QA_CHECKLIST.md
```

## Collaboration rules

### Rule 1: One area per agent

Agents should not edit unrelated areas unless necessary.

Bad:

```txt
Frontend agent changes OCR parser internals.
```

Good:

```txt
Frontend agent updates API types after backend route is documented.
```

### Rule 2: Keep interfaces typed

Backend responses should have Pydantic schemas.
Frontend API types should mirror those schemas.

### Rule 3: Write small testable slices

Prefer:

```txt
Import TXT
Render segments
Generate audio for one segment
Play sentence
```

Avoid:

```txt
Build full NaturalReader clone in one attempt.
```

### Rule 4: Do not overbuild before Phase 1 works

Avoid premature:

- word-level highlighting,
- cloud sync,
- EPUB,
- plugin marketplace,
- account system,
- React animation complexity,
- AI summaries,
- exotic OCR.

### Rule 5: Preserve original text

Filters must not permanently destroy original extracted text.

Always store:

```txt
original_text
display_text
clean_tts_text
```

### Rule 6: Cache by content and settings

TTS cache must be invalidated when:

- clean text changes,
- voice changes,
- model version changes,
- speed/settings change,
- pronunciation rules change.

### Rule 7: Log hard failures

If parsing/TTS fails, write logs and expose recoverable error status.

## Development workflow

Recommended order:

```txt
1. Create repo skeleton.
2. Build backend health endpoint.
3. Build SQLite models.
4. Build TXT import.
5. Build PDF import with PyMuPDF.
6. Build segmentation.
7. Build Chatterbox test generation.
8. Build TTS cache.
9. Build React reader.
10. Connect playback.
11. Add Docling.
12. Add filters.
13. Add Tauri packaging.
```

## Definition of done for agent tasks

Every task should include:

- working code,
- minimal test or manual verification,
- updated docs if interface changed,
- no unrelated refactors,
- no broken imports.

## Code style guidelines

### Python

- Use type hints.
- Use Pydantic for API schemas.
- Use pathlib for paths.
- Keep services modular.
- Avoid giant files.
- Avoid silent exception swallowing.

### TypeScript

- Use strict types.
- Avoid `any` unless unavoidable.
- Use a centralized API client.
- Keep UI components focused.
- Avoid business logic inside JSX.

## Commit/task format

When an agent completes work, it should summarize:

```txt
Changed:
- ...

Tested:
- ...

Known issues:
- ...

Next recommended step:
- ...
```

## Project guardrails

Do not:

- upload user files externally,
- require cloud services for MVP,
- use OpenAI by default,
- make Marker/Surya a hard dependency,
- break Mac-first local usage,
- store large audio blobs in SQLite,
- treat PDFs as plain strings only.

## When uncertain

Make the simplest local-first decision that keeps the pipeline intact.

The priority order is:

```txt
1. working local reader
2. clean architecture
3. high-quality TTS
4. good extraction
5. advanced OCR
6. polish
```

## Cursor prompt pattern

When starting an agent, use:

```txt
Read docs/README_INDEX.md first, then read the specific docs relevant to your role.
Do not change the architecture.
Work only on [area].
Implement [specific task].
After coding, report changed files, tests run, known issues, and next step.
```
