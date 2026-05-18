"""Document-scoped weak points and drill queue storage."""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from engine.paths import DATA_DIR

LEARNING_TRACES_DIR = DATA_DIR / "learning_traces"

WEAK_POINT_STATUSES = {"open", "closed", "archived"}
MASTERY_LEVELS = {"new", "weak", "improving", "solid"}
DRILL_STATUSES = {"queued", "answered", "missed", "mastered"}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def safe_id(value: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]", "_", value)


def trace_path(document_id: str) -> Path:
    return LEARNING_TRACES_DIR / f"{safe_id(document_id)}.json"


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


def default_trace(document_id: str) -> dict[str, Any]:
    return {
        "document_id": document_id,
        "weak_points": [],
        "drill_items": [],
        "updated_at": None,
    }


def get_trace(document_id: str) -> dict[str, Any]:
    data = _read_json(trace_path(document_id), default_trace(document_id))
    if not isinstance(data, dict):
        return default_trace(document_id)
    data.setdefault("document_id", document_id)
    data.setdefault("weak_points", [])
    data.setdefault("drill_items", [])
    data.setdefault("updated_at", None)
    return data


def save_trace(trace: dict[str, Any]) -> dict[str, Any]:
    trace["updated_at"] = utc_now_iso()
    _write_json(trace_path(trace["document_id"]), trace)
    return trace


def _new_id(prefix: str) -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"{prefix}_{stamp}_{uuid.uuid4().hex[:6]}"


def create_weak_point(
    document_id: str,
    *,
    title: str,
    description: str = "",
    status: str = "open",
    source_conversation_id: str | None = None,
    source_message_ids: list[str] | None = None,
    source_segment_ids: list[str] | None = None,
    learning_profile: str | None = None,
    mastery: str = "new",
    tags: list[str] | None = None,
) -> dict[str, Any]:
    now = utc_now_iso()
    item = {
        "id": _new_id("wp"),
        "title": title.strip() or "Untitled weak point",
        "description": description.strip(),
        "status": status if status in WEAK_POINT_STATUSES else "open",
        "source_conversation_id": source_conversation_id,
        "source_message_ids": source_message_ids or [],
        "source_segment_ids": source_segment_ids or [],
        "learning_profile": learning_profile,
        "created_at": now,
        "updated_at": now,
        "last_reviewed_at": None,
        "mastery": mastery if mastery in MASTERY_LEVELS else "new",
        "tags": tags or [],
    }
    trace = get_trace(document_id)
    trace["weak_points"].insert(0, item)
    save_trace(trace)
    return item


def update_weak_point(document_id: str, weak_point_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    trace = get_trace(document_id)
    for item in trace["weak_points"]:
        if item.get("id") != weak_point_id:
            continue
        for key in ("title", "description", "status", "mastery", "tags", "last_reviewed_at"):
            if key in patch and patch[key] is not None:
                item[key] = patch[key]
        if item.get("status") not in WEAK_POINT_STATUSES:
            item["status"] = "open"
        if item.get("mastery") not in MASTERY_LEVELS:
            item["mastery"] = "new"
        item["updated_at"] = utc_now_iso()
        save_trace(trace)
        return item
    return None


def delete_weak_point(document_id: str, weak_point_id: str) -> bool:
    trace = get_trace(document_id)
    before = len(trace["weak_points"])
    trace["weak_points"] = [item for item in trace["weak_points"] if item.get("id") != weak_point_id]
    trace["drill_items"] = [
        item for item in trace["drill_items"] if item.get("weak_point_id") != weak_point_id
    ]
    save_trace(trace)
    return len(trace["weak_points"]) != before


def create_drill_item(
    document_id: str,
    *,
    weak_point_id: str | None = None,
    question: str,
    expected_answer: str = "",
    status: str = "queued",
) -> dict[str, Any]:
    now = utc_now_iso()
    item = {
        "id": _new_id("drill"),
        "weak_point_id": weak_point_id,
        "question": question.strip() or "Write a question for this weak point.",
        "expected_answer": expected_answer.strip(),
        "status": status if status in DRILL_STATUSES else "queued",
        "created_at": now,
        "updated_at": now,
        "last_answer": None,
        "last_feedback": None,
    }
    trace = get_trace(document_id)
    trace["drill_items"].insert(0, item)
    save_trace(trace)
    return item


def update_drill_item(document_id: str, drill_item_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    trace = get_trace(document_id)
    for item in trace["drill_items"]:
        if item.get("id") != drill_item_id:
            continue
        for key in ("question", "expected_answer", "status", "last_answer", "last_feedback"):
            if key in patch and patch[key] is not None:
                item[key] = patch[key]
        if item.get("status") not in DRILL_STATUSES:
            item["status"] = "queued"
        if item["status"] in {"answered", "missed", "mastered"}:
            item["updated_at"] = utc_now_iso()
        else:
            item["updated_at"] = utc_now_iso()
        save_trace(trace)
        return item
    return None


def delete_drill_item(document_id: str, drill_item_id: str) -> bool:
    trace = get_trace(document_id)
    before = len(trace["drill_items"])
    trace["drill_items"] = [item for item in trace["drill_items"] if item.get("id") != drill_item_id]
    save_trace(trace)
    return len(trace["drill_items"]) != before


def open_weak_points(document_id: str, limit: int = 8) -> list[dict[str, Any]]:
    return [
        item for item in get_trace(document_id)["weak_points"]
        if item.get("status") == "open" and item.get("mastery") != "solid"
    ][:limit]


def queued_drills(document_id: str, limit: int = 5) -> list[dict[str, Any]]:
    return [
        item for item in get_trace(document_id)["drill_items"]
        if item.get("status") in {"queued", "missed"}
    ][:limit]
