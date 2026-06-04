# Zayn Activity History

Zayn keeps a local activity ledger so the assistant can answer questions like:

- What did you do recently?
- What tasks did you create?
- What did we search?
- What did we save today?

The log lives under:

`~/Library/Application Support/com.zayn/data/activity/activity_log.json`

## What Gets Logged

- proposed, confirmed, completed, canceled actions
- local tasks created or completed
- Apple Reminders created after confirmation
- Apple Calendar events created after confirmation
- Obsidian searches
- morning briefings
- other compact system events

The log stores concise titles, timestamps, status, source ids, and small metadata.

## What Is Not Logged

Zayn does not store API keys, raw prompts, full private profile files, or full document text in activity entries. Metadata is scrubbed for sensitive key names before it is written.

## UI

Activity History is available from Zayn Command. It is a trust/debug layer, not a dashboard: a calm timeline of what Zayn has done recently.

## Obsidian

If Obsidian direct write is enabled, recent activity can be mirrored to:

`{Obsidian Vault}/Assistant/Internal/Activity.md`

## Future Work

- richer links back to documents, conversations, artifacts, and tasks
- execution receipts for external integrations
- searchable activity history
- assistant answers that summarize activity by project or document
