# Zayn Actions And Tasks

Zayn actions are the foundation for turning conversation into local next steps.

An action is a proposed operation with a stable id, type, title, payload, source
document/conversation/message ids, status, and result. Zayn may propose an
action, but it does not execute local tasks until the user confirms.

## Initial Action Types

- `create_task`
- `create_follow_up`
- `save_note`
- `save_artifact`
- `create_weak_point`
- `create_drill_item`

This mission prioritizes local tasks and follow-ups. Note/artifact/weak-point
and drill actions wrap existing Zayn storage paths where useful.

## Local Task Storage

Tasks live under the canonical app data directory:

```text
~/Library/Application Support/com.zayn/data/tasks/tasks.json
```

Each task stores:

- title and description
- kind: `task` or `follow_up`
- status: `open`, `in_progress`, `completed`, or `canceled`
- priority
- optional due/reminder fields
- optional document/conversation/source message ids
- tags and metadata

No Apple Reminders, Calendar, email, or external service is used in this layer.

## Chat Action Cards

When the assistant router notices obvious action language such as “I should…”,
“I need to…”, or “remind me…”, the backend can return a proposed local action.
The UI displays a compact card with:

- Create
- Edit
- Dismiss

Confirming creates a local task and marks the action completed. Dismissing marks
the action canceled.

Editing an action opens the same focused Task Composer used by Command Center,
prefilled from the action payload. This keeps Zayn from silently turning vague
phrasing into a task without giving Salim a chance to adjust the title, priority,
due date, reminder, and notes.

## Manual Message Actions

Message menus can create a task or follow-up from either a user or assistant
message. Assistant messages also keep existing note, artifact, weak point, drill,
and copy actions.

Task/follow-up message actions open Task Composer rather than creating
immediately.

## Obsidian Mirroring

Local tasks live in App Support by default. If the advanced task mirror is
explicitly enabled in Settings, Zayn mirrors tasks to:

```text
{Obsidian Vault}/Documents/{Document}/Tasks.md
```

Task files are readable Markdown checklists with priority, kind, status, source,
and description metadata. Zayn does not write private learning profile content
into task files.

## Future Work

- Morning briefing from open tasks, reminders, weak points, and recent document work
- Editable task details in a richer UI
- Better extraction from conversations
- Apple Reminders/Calendar integration with explicit confirmation
- Email/action integrations with stricter safety gates

## Morning Briefing Foundation

Tasks now feed the local Morning Briefing. The briefing can surface open,
high-priority, due-today, and overdue tasks alongside recent document work and
weak points. This keeps Zayn assistant behavior local-first while preserving the
fields needed for future Apple Reminders, Calendar, and scheduled briefing
integrations.

## Assistant Router

Action proposals are now routed through Zayn Assistant Core. The router detects
task/follow-up language, planning language, Obsidian search requests, and study
drill requests before prompt construction. It proposes local actions without
executing them.

## Activity History and Apple Targets

Confirmed actions now write compact activity events so Zayn can answer what it did recently. Local tasks can also be pushed to Apple Reminders, but only after the user confirms the action. Calendar events and Apple Reminders are external targets, not silent background automations.
