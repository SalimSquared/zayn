"""Apple Calendar bridge using local AppleScript."""

from __future__ import annotations

from typing import Any

from engine.integrations.apple.schemas import (
    AppleIntegrationError,
    applescript_date,
    applescript_string,
    is_macos,
    run_osascript,
)


def status() -> dict[str, Any]:
    if not is_macos():
        return {"available": False, "permission_state": "unavailable", "message": "Apple Calendar is only available on macOS."}
    try:
        count = run_osascript('tell application "Calendar" to count calendars', timeout=10)
        return {"available": True, "permission_state": "working", "message": f"Calendar access working ({count or '0'} calendars)."}
    except AppleIntegrationError as exc:
        return {"available": True, "permission_state": "error", "message": str(exc)}


def list_events(*, start: str, end: str) -> list[dict[str, Any]]:
    start_expr = applescript_date(start)
    end_expr = applescript_date(end)
    script = f'''
set startDate to {start_expr}
set endDate to {end_expr}
set oldDelims to AppleScript's text item delimiters
set AppleScript's text item delimiters to tab
set rows to {{}}
tell application "Calendar"
  repeat with c in calendars
    set calName to name of c
    repeat with e in (events of c whose start date is greater than or equal to startDate and start date is less than endDate)
      set locationText to ""
      try
        set locationText to location of e
      end try
      set noteText to ""
      try
        set noteText to description of e
      end try
      set allDayText to "false"
      try
        set allDayText to allday event of e as string
      end try
      set end of rows to {{uid of e as string, summary of e as string, start date of e as string, end date of e as string, calName, locationText, noteText, allDayText}} as string
    end repeat
  end repeat
end tell
set AppleScript's text item delimiters to linefeed
set out to rows as string
set AppleScript's text item delimiters to oldDelims
return out
'''
    raw = run_osascript(script, timeout=8)
    events: list[dict[str, Any]] = []
    for line in raw.splitlines():
        parts = line.split("\t")
        if len(parts) < 8:
            continue
        events.append({
            "id": parts[0],
            "title": parts[1],
            "start": parts[2],
            "end": parts[3],
            "calendar_name": parts[4],
            "location": parts[5],
            "notes": parts[6],
            "all_day": parts[7].lower() == "true",
        })
    return events


def create_event(
    *,
    title: str,
    start_datetime: str,
    end_datetime: str,
    calendar_name: str | None = None,
    location: str = "",
    notes: str = "",
) -> dict[str, Any]:
    target = f'calendar {applescript_string(calendar_name)}' if calendar_name else "calendar 1"
    script = f'''
tell application "Calendar"
  set targetCalendar to {target}
  set newEvent to make new event at end of events of targetCalendar with properties {{summary:{applescript_string(title)}, start date:{applescript_date(start_datetime)}, end date:{applescript_date(end_datetime)}, location:{applescript_string(location)}, description:{applescript_string(notes)}}}
  return uid of newEvent
end tell
'''
    event_id = run_osascript(script, timeout=20)
    return {
        "id": event_id,
        "title": title,
        "start_datetime": start_datetime,
        "end_datetime": end_datetime,
        "calendar_name": calendar_name,
        "location": location,
        "notes": notes,
    }
