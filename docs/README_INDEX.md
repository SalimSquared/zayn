# Zayn Agent Documentation Index

Zayn is a Mac desktop app for local-first document reading, OCR cleanup, and high-quality text-to-speech playback.

This directory is designed to be dropped directly into the repository as:

```txt
zayn/
  docs/
    README_INDEX.md
    01_PRODUCT_REQUIREMENTS.md
    02_SYSTEM_ARCHITECTURE.md
    03_ENGINE_PIPELINE.md
    04_FRONTEND_UX_STATE.md
    05_API_DB_SCHEMA.md
    06_AGENT_WORKFLOW.md
    07_PHASE_0_1_BUILD_SPEC.md
    08_CURSOR_MASTER_PROMPTS.md
    DEV_WORKFLOW.md
    MAC_PACKAGING.md
    TTS_PERFORMANCE.md
```

## Read order for Cursor agents

Agents should read the documents in this order:

1. `01_PRODUCT_REQUIREMENTS.md`
2. `02_SYSTEM_ARCHITECTURE.md`
3. `03_ENGINE_PIPELINE.md`
4. `05_API_DB_SCHEMA.md`
5. `04_FRONTEND_UX_STATE.md`
6. `06_AGENT_WORKFLOW.md`
7. `07_PHASE_0_1_BUILD_SPEC.md`
8. `08_CURSOR_MASTER_PROMPTS.md`
9. `DEV_WORKFLOW.md`
10. `MAC_PACKAGING.md`
11. `TTS_PERFORMANCE.md`
12. `KNOWLEDGE_WEAVING.md`
13. `OBSIDIAN_VAULT_HYGIENE.md`
14. `PASTED_TEXT_DOCUMENTS.md`
15. `ZAYN_PROJECTS.md`
16. `PROJECTS_V1.md`
17. `PROJECT_CHAT_CONTEXT.md`
18. `PROJECT_MEMORY.md`
19. `PROJECT_MAP.md`
20. `PROJECT_TOOLS.md`
21. `PROJECT_CONTEXT_PACKS.md`
22. `PROJECT_KNOWLEDGE_WEAVING.md`
23. `PROJECT_SYNTHESIS.md`

## Core build decision

Zayn is not a simple TTS wrapper.

It is a local-first reading engine:

```txt
document import
  → structured extraction
  → OCR/layout correction
  → readable text stream
  → user filters/margins
  → sentence segmentation
  → Chatterbox TTS generation
  → local audio cache
  → synchronized highlighting
  → persistent document progress
```

## Non-negotiable product principles

1. **Local-first:** documents, parsed text, audio cache, and user settings live locally by default.
2. **Structured documents:** never reduce a document to one giant text blob.
3. **Segmented TTS:** generate audio per sentence or short paragraph, not entire books at once.
4. **Cache everything:** repeated listening should not regenerate audio.
5. **User-controlled cleanup:** OCR and AI filters must be inspectable and reversible.
6. **Mac-first:** prioritize smooth local Mac desktop usage before cloud hosting.
7. **High-quality reading:** the app should feel like a serious study tool, not a toy demo.
8. **Open-source-compatible core:** default to permissive/core-safe tools where possible; optional GPL/power tools must be isolated behind adapters.

## Chosen stack

```txt
Desktop shell: Tauri
Frontend: React + Vite + TypeScript
Backend engine: Python FastAPI sidecar
Database: SQLite
Document parsing: PyMuPDF fast path + Docling primary parser
Optional OCR power mode: Marker/Surya adapter
TTS: Chatterbox
Audio cache: local filesystem + SQLite metadata
Packaging target: macOS desktop app
```

## Definition of alive

Zayn is alive when a user can:

1. import a PDF,
2. extract readable paragraphs,
3. press play,
4. hear Chatterbox-generated audio,
5. see the active sentence highlighted,
6. pause/resume,
7. close the app,
8. reopen and continue where they left off.
