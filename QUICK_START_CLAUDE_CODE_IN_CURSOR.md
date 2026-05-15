# Quick Start — Using Claude Code inside Cursor for KalamReader

This pack is designed so you do not have to manually create the Claude Code files.

Drop the contents of this ZIP into the root of your KalamReader repo.

Your repo should look like this:

```txt
kalam-reader/
  CLAUDE.md
  QUICK_START_CLAUDE_CODE_IN_CURSOR.md
  docs/
    README_INDEX.md
    01_PRODUCT_REQUIREMENTS.md
    ...
  .claude/
    agents/
      architect-agent.md
      backend-agent.md
      frontend-agent.md
      ocr-agent.md
      tts-agent.md
      qa-agent.md
      build-orchestrator-agent.md
  .cursor/
    rules/
      kalamreader.mdc
```

## What this pack does

- `docs/` explains the product, architecture, engine pipeline, frontend state, API/database schema, agent workflow, and Phase 0/1 build plan.
- `CLAUDE.md` gives Claude Code the project-wide rules.
- `.claude/agents/` gives Claude Code specialized subagents.
- `.cursor/rules/kalamreader.mdc` gives Cursor IDE project rules if you also use Cursor Agent.

## How to begin

Open the `kalam-reader` folder in Cursor.

Then open Claude Code in the integrated terminal or however you normally run it.

Start with this prompt:

```txt
Read CLAUDE.md and docs/README_INDEX.md. Then use the build-orchestrator-agent to identify the first smallest mission for KalamReader. Do not edit files yet. Just explain the plan.
```

Then use this prompt for the first actual implementation mission:

```txt
Use the backend-agent and architect-agent as needed.

Read CLAUDE.md, docs/README_INDEX.md, and docs/07_PHASE_0_1_BUILD_SPEC.md.

First mission: create the KalamReader repo skeleton only.

Create:

- apps/web/ for the future React frontend
- engine/api/ for the FastAPI backend
- engine/document_parser/
- engine/tts/
- engine/db/
- engine/storage/
- tests/fixtures/

Add small README files explaining each folder.

Do not implement OCR.
Do not implement TTS.
Do not implement Tauri.
Do not modify docs.

Before editing, summarize the planned tree. After editing, list changed files and next test commands.
```

## Best workflow

Use this rhythm:

```txt
Prompt → Review changes → Run/test → Fix → Commit
```

Recommended commit style:

```bash
git add .
git commit -m "Create KalamReader repo skeleton"
```

Then continue one mission at a time.

## Recommended mission order

1. Repo skeleton
2. FastAPI health endpoint
3. React frontend shell
4. Frontend/backend health connection
5. PyMuPDF PDF import spike
6. Display imported segments in frontend
7. Chatterbox TTS spike
8. Segment-level TTS endpoint
9. Playback and highlighting
10. Audio cache and reading progress

## Do not start with these

- full Tauri packaging
- advanced OCR
- Arabic OCR
- Marker/Surya integration
- word-level highlighting
- full audiobook export
- cloud hosting

Those come later, after the first vertical slice works.
