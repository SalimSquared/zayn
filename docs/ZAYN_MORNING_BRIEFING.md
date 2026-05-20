# Zayn Morning Briefing

Morning Briefing is the first local personal-assistant surface in Zayn. It
helps Salim reconnect with current work without adding Apple Calendar,
Reminders, background notifications, or realtime voice.

## Data Sources

The v1 briefing is deterministic and local-first. It can use:

- open local tasks and follow-ups
- high-priority, due-today, and overdue tasks when dates exist
- recently imported documents
- recent document conversations
- recent artifacts
- open weak points and queued drills
- document workspace memory summaries

Every source is optional. If one store is missing or empty, the briefing still
renders with a useful fallback.

Assistant Core can include a bounded briefing context when the user asks
planning questions such as “what should I focus on today?” or “what should I do
next?” The briefing is not included in every document question.

## Style

The briefing is intentionally short:

```text
Good morning, Salim.

Here is what Zayn sees:
...
Start with the smallest concrete move.
```

It should sound calm, direct, and execution-oriented. It is not a corporate
dashboard and should not invent urgency.

## API

```text
GET /briefing/today
POST /briefing/today/save
```

`GET /briefing/today` returns structured sections plus Markdown and
`spoken_text`.

`POST /briefing/today/save` writes the current briefing to Obsidian if direct
Obsidian writing is enabled.

## UI

The left library rail exposes a quiet `Morning Briefing` entry. The briefing
modal supports:

- section view
- Copy Markdown
- Save to Obsidian
- Listen, using Azure Ollie through the existing TTS benchmark/generation path

If Azure Speech is not configured, the briefing still works and Listen reports
the normal TTS configuration error.

## Obsidian

When Obsidian writing is enabled, saved briefings go to:

```text
{Obsidian Vault}/Zayn System/Briefings/YYYY-MM-DD Morning Briefing.md
```

The file contains frontmatter:

```yaml
---
type: zayn-briefing
date: YYYY-MM-DD
created_at: ...
---
```

Zayn does not write API keys, private learning profile content, generated
audio, or vault internals into briefing files.

## Future Work

- Apple Calendar and Apple Reminders with explicit permission
- scheduled briefings
- richer synthesis using the configured LLM with local fallback
- voice-first briefing mode
- morning/evening review flows
- task aging and open-loop prioritization

## Apple Calendar and Reminders Context

Morning Briefing can include today's Apple Calendar events and open Apple Reminders when the local macOS integration is available and enabled in Settings. If macOS access is denied or unavailable, Zayn falls back to local tasks, documents, weak points, and workspace memory.
