#!/usr/bin/env bash
set -euo pipefail

mkdir -p .claude/agents

if [ -d "CLAUDE_AGENTS_VISIBLE_BACKUP" ]; then
  cp CLAUDE_AGENTS_VISIBLE_BACKUP/*.md .claude/agents/
  echo "Installed Claude agents into .claude/agents"
  ls -la .claude/agents
else
  echo "ERROR: CLAUDE_AGENTS_VISIBLE_BACKUP folder not found." >&2
  exit 1
fi
