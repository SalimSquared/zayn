# Zayn — Claude Code Project Instructions

Zayn is a Mac desktop, local-first reading app inspired by NaturalReader.

> Zayn was originally developed under the name **KalamReader**. The project,
> packages, and app identity are now **Zayn**. The on-disk repository folder
> may still be `kalam-reader`; the recommended path is `/Users/salim/zayn`
> (rename with `mv /Users/salim/kalam-reader /Users/salim/zayn`).

The product goal is to import PDFs, Arabic/English books, scanned documents, textbooks, lecture notes, and pasted text; convert them into a clean reading stream; generate high-quality local text-to-speech; cache audio; and synchronize playback with sentence highlighting.

## Final intended stack

- Platform: Mac desktop app
- Desktop shell: Tauri, added after the local web prototype works
- Frontend: React + TypeScript + Vite
- Backend: Python FastAPI
- Database: SQLite
- Storage: local filesystem only
- First PDF extraction path: PyMuPDF
- Advanced document parsing/OCR later: Docling
- Optional personal-use OCR plugins later: Marker/Surya
- TTS: Chatterbox first
- Future fallback voices: macOS system voices, OpenAI, Azure, or other providers only if explicitly requested

## Non-negotiable architecture

Never treat a document as one giant text blob.

The core pipeline is:

Document
→ pages
→ blocks
→ segments
→ clean TTS text
→ cached audio
→ playback/highlight sync

Do not bypass this pipeline.

Do not send full raw document text directly to TTS.

Do not build the whole app at once.

Work in small vertical slices.

## Required docs to read before major work

Start with:

- docs/README_INDEX.md
- docs/01_PRODUCT_REQUIREMENTS.md
- docs/02_SYSTEM_ARCHITECTURE.md
- docs/03_ENGINE_PIPELINE.md
- docs/05_API_DB_SCHEMA.md
- docs/07_PHASE_0_1_BUILD_SPEC.md

For frontend work, also read:

- docs/04_FRONTEND_UX_STATE.md

For agent workflow, also read:

- docs/06_AGENT_WORKFLOW.md
- docs/08_CURSOR_MASTER_PROMPTS.md

## Protected files and folders

Do not modify these unless the user explicitly asks:

- docs/
- .claude/
- .cursor/
- data/

Never delete files or folders without explicitly explaining why and getting permission.

Never run destructive commands such as `rm -rf`, database resets, or mass rewrites unless the user explicitly authorizes them.

Never add cloud services, authentication, production deployment, or billing unless the user explicitly asks.

## Development style

Before editing files:

1. State which docs you read.
2. Explain the planned file changes.
3. Explain how the change will be tested.

After editing files:

1. List changed files.
2. Give exact run/test commands.
3. Explain what works now.
4. Explain what remains.

Prefer boring, maintainable code over clever code.

Prefer small commits and small missions.

## Phase order

Phase 0:

- Repo skeleton
- FastAPI health endpoint
- React shell
- Chatterbox spike
- PyMuPDF extraction spike

Phase 1:

- PDF import endpoint
- Local document storage
- Pages/blocks/segments data model
- Segment rendering in frontend
- Segment-level TTS generation
- Audio cache
- Sentence/segment highlighting
- Reading progress

Phase 2:

- NaturalReader-style filters
- Margins
- Headers/footers/page number skipping
- Pronunciation rules
- Prebuffering
- Better reader UX

Phase 3:

- Docling advanced OCR
- Arabic mode
- scanned PDFs
- mixed Arabic/English handling
- OCR verification UI

## Default response discipline

When asked to implement a task, do not immediately rewrite the whole project.

Keep the scope narrow.

If a task is ambiguous, choose the simplest version consistent with the docs and state your assumption.

