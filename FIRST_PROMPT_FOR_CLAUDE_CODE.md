# First Prompt for Claude Code inside Cursor

Paste this into Claude Code after opening the KalamReader repo folder:

```txt
We are working on KalamReader.

First, read:

- CLAUDE.md
- docs/README_INDEX.md
- docs/06_AGENT_WORKFLOW.md
- docs/07_PHASE_0_1_BUILD_SPEC.md
- .claude/agents/build-orchestrator-agent.md
- .claude/agents/backend-agent.md

Before editing, verify the project structure by checking:

- docs/
- .cursor/rules/kalamreader.mdc
- .claude/agents/
- apps/web/
- engine/api/routes/
- engine/document_parser/
- engine/tts/
- engine/db/
- engine/storage/
- tests/fixtures/
- data/

Use the build-orchestrator-agent to plan the first smallest implementation mission, then use the backend-agent to execute it.

Mission:
Implement only the FastAPI backend health endpoint.

Create or update only what is necessary for:

- engine/api/main.py
- engine/api/routes/health.py
- engine/api/settings.py
- requirements.txt or pyproject.toml
- minimal __init__.py files if needed

GET /health must return exactly:

{
  "status": "ok",
  "app": "KalamReader"
}

Do not implement TTS.
Do not implement Chatterbox.
Do not implement OCR.
Do not implement PDF import.
Do not implement React UI.
Do not implement database models yet.
Do not modify docs unless absolutely necessary.
Do not delete files.

After editing:

1. List every changed or created file.
2. Give the exact command to run the backend.
3. Give the exact URL to test /health.
4. Give one suggested git commit message.
5. Stop and wait for my confirmation before doing the next mission.
```
