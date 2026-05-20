"""Local assistant activity ledger for Zayn.

The activity log is a compact execution history. It records what Zayn did,
not raw prompts, private profile contents, API keys, or giant document text.
"""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from engine.paths import DATA_DIR

ACTIVITY_DIR = DATA_DIR / "activity"
ACTIVITY_PATH = ACTIVITY_DIR / "activity_log.json"

EVENT_TYPES = {
    "action_proposed",
    "action_confirmed",
    "action_completed",
    "action_canceled",
    "task_created",
    "task_completed",
    "reminder_created",
    "calendar_event_created",
    "artifact_created",
    "note_saved",
    "obsidian_search",
    "briefing_generated",
    "tts_generated",
    "document_imported",
    "weak_point_created",
    "drill_created",
    "system_event",
}

EVENT_STATUSES = {"info", "pending", "completed", "failed", "canceled"}
SENSITIVE_KEYS = {"api_key", "key", "secret", "token", "password", "prompt", "personal_context", "profile_content"}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _new_id() -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"evt_{stamp}_{uuid.uuid4().hex[:6]}"


def _read_json(path: Path, fallback: Any) -> Any:
    if not path.exists():
        return fallback
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return fallback


def _write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def _clean_text(value: str | None, fallback: str = "") -> str:
    text = " ".join((value or "").split())
    return (text or fallback)[:500]


def _scrub(value: Any) -> Any:
    if isinstance(value, dict):
        scrubbed: dict[str, Any] = {}
        for key, item in value.items():
            if any(marker in key.lower() for marker in SENSITIVE_KEYS):
                scrubbed[key] = "[redacted]"
            else:
                scrubbed[key] = _scrub(item)
        return scrubbed
    if isinstance(value, list):
        return [_scrub(item) for item in value[:50]]
    if isinstance(value, str):
        return value[:1000]
    return value


def _all_events() -> list[dict[str, Any]]:
    data = _read_json(ACTIVITY_PATH, [])
    return data if isinstance(data, list) else []


def _save_events(events: list[dict[str, Any]]) -> None:
    events.sort(key=lambda item: item.get("created_at", ""), reverse=True)
    _write_json(ACTIVITY_PATH, events[:1000])


def record_activity(
    *,
    event_type: str,
    title: str,
    description: str = "",
    source: dict[str, Any] | None = None,
    metadata: dict[str, Any] | None = None,
    status: str = "info",
) -> dict[str, Any]:
    now = utc_now_iso()
    event = {
        "id": _new_id(),
        "type": event_type if event_type in EVENT_TYPES else "system_event",
        "title": _clean_text(title, "Zayn activity"),
        "description": _clean_text(description),
        "created_at": now,
        "source": _scrub(source or {}),
        "metadata": _scrub(metadata or {}),
        "status": status if status in EVENT_STATUSES else "info",
    }
    events = _all_events()
    events.insert(0, event)
    _save_events(events)
    return event


def list_activity(
    *,
    event_type: str | None = None,
    document_id: str | None = None,
    since: str | None = None,
    limit: int = 50,
) -> list[dict[str, Any]]:
    events = _all_events()
    if event_type:
        events = [item for item in events if item.get("type") == event_type]
    if document_id:
        events = [
            item for item in events
            if (item.get("source") or {}).get("document_id") == document_id
            or (item.get("metadata") or {}).get("document_id") == document_id
        ]
    if since:
        events = [item for item in events if item.get("created_at", "") >= since]
    return events[: max(1, min(limit, 200))]


def get_activity(event_id: str) -> dict[str, Any] | None:
    return next((item for item in _all_events() if item.get("id") == event_id), None)
