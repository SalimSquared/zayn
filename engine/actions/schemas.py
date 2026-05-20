"""Shared action constants and helpers."""

from __future__ import annotations

ACTION_TYPES = {
    "create_task",
    "create_follow_up",
    "save_note",
    "save_artifact",
    "create_weak_point",
    "create_drill_item",
    "create_apple_reminder",
    "create_calendar_event",
}

ACTION_STATUSES = {"proposed", "confirmed", "completed", "canceled", "failed"}

ACTION_LABELS = {
    "create_task": "Create task",
    "create_follow_up": "Create follow-up",
    "save_note": "Save note",
    "save_artifact": "Save artifact",
    "create_weak_point": "Create weak point",
    "create_drill_item": "Create drill item",
    "create_apple_reminder": "Create Apple Reminder",
    "create_calendar_event": "Create Calendar event",
}


def normalize_action_type(action_type: str | None) -> str:
    raw = (action_type or "create_task").strip().lower()
    return raw if raw in ACTION_TYPES else "create_task"


def normalize_action_status(status: str | None) -> str:
    raw = (status or "proposed").strip().lower()
    return raw if raw in ACTION_STATUSES else "proposed"


def action_label(action_type: str) -> str:
    return ACTION_LABELS.get(action_type, action_type.replace("_", " ").title())
