# Zayn Apple Calendar and Reminders

Zayn can use local macOS Apple Calendar and Reminders as assistant context.

This is intentionally cautious:

- Reading Calendar/Reminders context is local and permission-gated by macOS.
- Creating Apple Reminders or Calendar events requires explicit user confirmation.
- Zayn does not delete or edit existing Apple Calendar/Reminder items in this version.
- Local Zayn tasks remain the source of truth inside Zayn.

## Bridge

The first version uses local AppleScript through `/usr/bin/osascript` from the Python backend. This fits the current local-first macOS app and can later be replaced by an EventKit/Tauri bridge if needed.

Backend modules:

- `engine/integrations/apple/calendar.py`
- `engine/integrations/apple/reminders.py`
- `engine/api/routes/apple.py`

## Status

`GET /integrations/apple/status`

Returns whether Calendar and Reminders are available and whether a lightweight query works. If macOS permission is missing, System Settings → Privacy & Security may need to grant access.

## Read APIs

Calendar:

`GET /integrations/apple/calendar/events?start=YYYY-MM-DDTHH:MM:SS&end=YYYY-MM-DDTHH:MM:SS`

Reminders:

`GET /integrations/apple/reminders?open_only=true`

## Confirmed Creation Actions

Action types:

- `create_apple_reminder`
- `create_calendar_event`

These actions must be proposed and confirmed before execution. Zayn may suggest them in chat, but it must not silently create external items.

## Task to Apple Reminder

Open local Zayn tasks can be pushed to Apple Reminders with “Add to Reminders.” After creation, the local task metadata records that an Apple Reminder was created.

## Morning Briefing

If enabled in Settings → Apple Integrations, Morning Briefing includes:

- today’s Apple Calendar events
- open Apple Reminders
- local Zayn tasks

If Apple access fails, briefing falls back to local Zayn data.

## Limitations

- no two-way sync yet
- no Apple Calendar/Reminder editing or deletion
- no background notifications
- no Apple Calendar recurring event support
- AppleScript may be replaced by EventKit later
