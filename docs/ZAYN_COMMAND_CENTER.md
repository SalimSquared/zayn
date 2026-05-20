# Zayn Command Center

Command Center is the lightweight execution surface for Zayn. It is meant to
feel like a calm command palette, not a dashboard.

## Purpose

Command Center gives fast access to:

- Morning Briefing
- Create Task
- Create Follow-up
- Search Obsidian
- Open Tasks
- Open Miss List
- Review Weak Points
- Open Recent Document
- Ask Zayn
- Open Settings
- Open Loops

Commands are grouped by intent: Today, Capture, Search, Document, Learning,
Workspace, and Settings.

## Task Composer

Task and follow-up creation now uses a focused composer instead of dumping the
user into the Tasks panel.

Fields:

- title
- description
- kind: task or follow-up
- priority
- due date
- reminder time
- linked document/conversation when available
- tags

This remains local-only. There is no Apple Reminders or Calendar integration in
this layer.

## Action Cards

Action proposal cards support:

- Create
- Edit
- Dismiss

Edit opens the same task composer with the proposal payload prefilled. Confirm
executes the action payload. Dismiss cancels the proposal.

## Tool And Context Trace

Assistant responses can include a collapsed trace:

```text
Used document, memory, personal context, 2 tasks
```

Expanded details show counts and booleans:

- document context segment count
- thread memory included
- personal context included
- learning lens id
- tasks included
- weak points included
- Obsidian search result count
- actions suggested

The trace never includes raw prompts, private profile contents, API keys, or
full `working_with_salim.md` content.

## Obsidian Search UX

Command Center search shows local note titles, relative paths, snippets, and a
Copy path action. Zayn chat can also use search results when the user asks to
search notes.

## Open Loops

Open Loops is a quick status view, separate from Morning Briefing. It shows:

- open tasks and follow-ups
- weak point count for the selected document
- queued drill count for the selected document

## Future

- Apple Calendar and Apple Reminders with explicit confirmation
- Gmail and external action integrations
- deeper command keyboard navigation
- push-to-talk
- realtime Jarvis mode
