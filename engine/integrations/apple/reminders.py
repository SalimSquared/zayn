"""Apple Reminders bridge using local AppleScript."""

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
        return {"available": False, "permission_state": "unavailable", "message": "Apple Reminders is only available on macOS."}
    try:
        count = run_osascript('tell application "Reminders" to count lists', timeout=10)
        return {"available": True, "permission_state": "working", "message": f"Reminders access working ({count or '0'} lists)."}
    except AppleIntegrationError as exc:
        return {"available": True, "permission_state": "error", "message": str(exc)}


def list_reminders(*, open_only: bool = True, due_today: bool = False, list_name: str | None = None) -> list[dict[str, Any]]:
    filter_completed = " whose completed is false" if open_only else ""
    list_selector = applescript_string(list_name) if list_name else ""
    due_filter = """
        set todayStart to current date
        set time of todayStart to 0
        set todayEnd to todayStart + (24 * hours)
""" if due_today else ""
    due_condition = " and due date of r is not missing value and due date of r is greater than or equal to todayStart and due date of r is less than todayEnd" if due_today else ""
    target_lists = (
        f"{{list {list_selector}}}"
        if list_name
        else "lists"
    )
    script = f'''
{due_filter}
set oldDelims to AppleScript's text item delimiters
set AppleScript's text item delimiters to tab
set rows to {{}}
set firstItem to true
tell application "Reminders"
  repeat with l in {target_lists}
    set listName to name of l
    repeat with r in (reminders of l{filter_completed})
      if true{due_condition} then
        set dueText to ""
        if due date of r is not missing value then set dueText to due date of r as string
        set noteText to ""
        try
          set noteText to body of r
        end try
        set end of rows to {{id of r as string, name of r as string, completed of r as string, listName, dueText, noteText}} as string
      end if
    end repeat
  end repeat
end tell
set AppleScript's text item delimiters to linefeed
set out to rows as string
set AppleScript's text item delimiters to oldDelims
return out
'''
    raw = run_osascript(script, timeout=8)
    items: list[dict[str, Any]] = []
    for line in raw.splitlines():
        parts = line.split("\t")
        if len(parts) < 6:
            continue
        items.append({
            "id": parts[0],
            "title": parts[1],
            "completed": parts[2].lower() == "true",
            "list_name": parts[3],
            "due_date": parts[4] or None,
            "notes": parts[5],
        })
    return items


def create_reminder(
    *,
    title: str,
    notes: str = "",
    due_date: str | None = None,
    list_name: str | None = None,
) -> dict[str, Any]:
    target = f'list {applescript_string(list_name)}' if list_name else "default list"
    due_clause = f"set due date of newReminder to {applescript_date(due_date)}" if due_date else ""
    script = f'''
tell application "Reminders"
  set targetList to {target}
  set newReminder to make new reminder at end of targetList with properties {{name:{applescript_string(title)}, body:{applescript_string(notes)}}}
  {due_clause}
  return id of newReminder
end tell
'''
    reminder_id = run_osascript(script, timeout=20)
    return {
        "id": reminder_id,
        "title": title,
        "notes": notes,
        "due_date": due_date,
        "list_name": list_name,
    }
