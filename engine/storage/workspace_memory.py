"""Document workspace memory storage."""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from engine.paths import DATA_DIR

WORKSPACE_MEMORY_DIR = DATA_DIR / "workspace_memory"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def safe_id(value: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]", "_", value)


def memory_path(document_id: str) -> Path:
    return WORKSPACE_MEMORY_DIR / f"{safe_id(document_id)}.json"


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


def default_memory(document_id: str) -> dict[str, Any]:
    return {
        "document_id": document_id,
        "summary": "",
        "memory_items": [],
        "updated_at": None,
    }


def get_workspace_memory(document_id: str) -> dict[str, Any]:
    data = _read_json(memory_path(document_id), default_memory(document_id))
    if not isinstance(data, dict):
        return default_memory(document_id)
    data.setdefault("document_id", document_id)
    data.setdefault("summary", "")
    data.setdefault("memory_items", [])
    data.setdefault("updated_at", None)
    return data


def save_workspace_memory(
    document_id: str,
    *,
    summary: str,
    memory_items: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    payload = get_workspace_memory(document_id)
    payload["summary"] = summary.strip()
    payload["memory_items"] = memory_items if memory_items is not None else payload.get("memory_items", [])
    payload["updated_at"] = utc_now_iso()
    _write_json(memory_path(document_id), payload)
    return payload


def memory_item(
    *,
    item_type: str,
    text: str,
    source_conversation_id: str | None = None,
    source_message_ids: list[str] | None = None,
) -> dict[str, Any]:
    return {
        "id": f"mem_{uuid.uuid4().hex[:8]}",
        "type": item_type,
        "text": text,
        "source_conversation_id": source_conversation_id,
        "source_message_ids": source_message_ids or [],
        "created_at": utc_now_iso(),
    }
