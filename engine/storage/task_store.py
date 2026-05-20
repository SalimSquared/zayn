"""Local task and follow-up storage for Zayn.

Tasks are local-only assistant memory. They are intentionally simple so they can
later feed richer assistants, morning briefings, or external integrations
without committing Zayn to Apple Reminders/Calendar yet.
"""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from engine.paths import DATA_DIR

TASKS_DIR = DATA_DIR / "tasks"
TASKS_PATH = TASKS_DIR / "tasks.json"

TASK_STATUSES = {"open", "in_progress", "completed", "canceled"}
TASK_PRIORITIES = {"low", "normal", "high"}
TASK_KINDS = {"task", "follow_up"}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _new_id(prefix: str = "task") -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"{prefix}_{stamp}_{uuid.uuid4().hex[:6]}"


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
    return re.sub(r"\s+", " ", (value or "").strip()) or fallback


def _normalize_status(value: str | None) -> str:
    raw = (value or "open").strip().lower()
    return raw if raw in TASK_STATUSES else "open"


def _normalize_priority(value: str | None) -> str:
    raw = (value or "normal").strip().lower()
    return raw if raw in TASK_PRIORITIES else "normal"


def _normalize_kind(value: str | None) -> str:
    raw = (value or "task").strip().lower()
    return raw if raw in TASK_KINDS else "task"


def _all_tasks() -> list[dict[str, Any]]:
    data = _read_json(TASKS_PATH, [])
    return data if isinstance(data, list) else []


def _save_tasks(tasks: list[dict[str, Any]]) -> None:
    tasks.sort(key=lambda item: item.get("updated_at", ""), reverse=True)
    _write_json(TASKS_PATH, tasks)


def list_tasks(
    *,
    status: str | None = None,
    document_id: str | None = None,
    open_only: bool = False,
    kind: str | None = None,
) -> list[dict[str, Any]]:
    tasks = _all_tasks()
    if open_only:
        tasks = [item for item in tasks if item.get("status") in {"open", "in_progress"}]
    elif status:
        normalized = _normalize_status(status)
        tasks = [item for item in tasks if item.get("status") == normalized]
    if document_id:
        tasks = [item for item in tasks if item.get("document_id") == document_id]
    if kind:
        normalized_kind = _normalize_kind(kind)
        tasks = [item for item in tasks if item.get("kind") == normalized_kind]
    return tasks


def get_task(task_id: str) -> dict[str, Any] | None:
    return next((item for item in _all_tasks() if item.get("id") == task_id), None)


def create_task(
    *,
    title: str,
    description: str = "",
    kind: str = "task",
    status: str = "open",
    priority: str = "normal",
    due_date: str | None = None,
    reminder_at: str | None = None,
    document_id: str | None = None,
    conversation_id: str | None = None,
    source_message_ids: list[str] | None = None,
    tags: list[str] | None = None,
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    now = utc_now_iso()
    normalized_status = _normalize_status(status)
    task = {
        "id": _new_id("task"),
        "title": _clean_text(title, "Untitled task"),
        "description": (description or "").strip(),
        "kind": _normalize_kind(kind),
        "status": normalized_status,
        "priority": _normalize_priority(priority),
        "due_date": due_date,
        "reminder_at": reminder_at,
        "document_id": document_id,
        "conversation_id": conversation_id,
        "source_message_ids": source_message_ids or [],
        "tags": tags or [],
        "created_at": now,
        "updated_at": now,
        "completed_at": now if normalized_status == "completed" else None,
        "metadata": metadata or {},
    }
    tasks = _all_tasks()
    tasks.insert(0, task)
    _save_tasks(tasks)
    return task


def update_task(task_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    tasks = _all_tasks()
    for item in tasks:
        if item.get("id") != task_id:
            continue
        previous_status = item.get("status")
        for key in (
            "title",
            "description",
            "kind",
            "status",
            "priority",
            "due_date",
            "reminder_at",
            "document_id",
            "conversation_id",
            "source_message_ids",
            "tags",
            "metadata",
        ):
            if key in patch:
                item[key] = patch[key]
        item["title"] = _clean_text(item.get("title"), "Untitled task")
        item["kind"] = _normalize_kind(item.get("kind"))
        item["status"] = _normalize_status(item.get("status"))
        item["priority"] = _normalize_priority(item.get("priority"))
        item["updated_at"] = utc_now_iso()
        if item["status"] == "completed" and previous_status != "completed":
            item["completed_at"] = item["updated_at"]
        if item["status"] != "completed":
            item["completed_at"] = None
        _save_tasks(tasks)
        return item
    return None


def delete_task(task_id: str) -> bool:
    tasks = _all_tasks()
    next_tasks = [item for item in tasks if item.get("id") != task_id]
    _save_tasks(next_tasks)
    return len(next_tasks) != len(tasks)


def complete_task(task_id: str) -> dict[str, Any] | None:
    return update_task(task_id, {"status": "completed"})
