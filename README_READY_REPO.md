# KalamReader Ready Repo Pack

This folder is the intended starting repo for KalamReader.

It already includes:

- `docs/` — the product, architecture, engine, API, workflow, and Cursor prompt docs
- `.cursor/rules/kalamreader.mdc` — Cursor project rule
- `.claude/agents/` — Claude Code project subagents
- `CLAUDE.md` — Claude Code project instructions
- basic empty repo skeleton folders for frontend, backend, engine, tests, and local data

## Important

The `.claude` and `.cursor` folders are hidden folders on macOS because they start with a dot.
If you do not see `.claude` in Finder, that does not necessarily mean it is missing.
In Cursor/VS Code, you should see both `.cursor` and `.claude` if the explorer is showing hidden files.

To verify from Terminal:

```bash
ls -la
ls -la .claude/agents
```

If `.claude/agents` is somehow missing, run:

```bash
bash install_claude_agents_if_missing.sh
```

## First Claude Code task

Use the prompt in `FIRST_PROMPT_FOR_CLAUDE_CODE.md`.
