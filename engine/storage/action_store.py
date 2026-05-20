"""Persistent action proposal storage for Zayn."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from engine.actions.schemas import action_label, normalize_action_status, normalize_action_type
from engine.paths import DATA_DIR

ACTIONS_DIR = DATA_DIR / "actions"
ACTIONS_PATH = ACTIONS_DIR / "actions.json"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _new_id() -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"act_{stamp}_{uuid.uuid4().hex[:6]}"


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


def _all_actions() -> list[dict[str, Any]]:
    data = _read_json(ACTIONS_PATH, [])
    return data if isinstance(data, list) else []


def _save_actions(actions: list[dict[str, Any]]) -> None:
    actions.sort(key=lambda item: item.get("updated_at", ""), reverse=True)
    _write_json(ACTIONS_PATH, actions)


def list_actions(status: str | None = None, document_id: str | None = None) -> list[dict[str, Any]]:
    actions = _all_actions()
    if status:
        actions = [item for item in actions if item.get("status") == normalize_action_status(status)]
    if document_id:
        actions = [
            item for item in actions
            if (item.get("source") or {}).get("document_id") == document_id
            or (item.get("payload") or {}).get("document_id") == document_id
        ]
    return actions


def get_action(action_id: str) -> dict[str, Any] | None:
    return next((item for item in _all_actions() if item.get("id") == action_id), None)


def create_action(
    *,
    action_type: str,
    title: str,
    description: str = "",
    payload: dict[str, Any] | None = None,
    source: dict[str, Any] | None = None,
    requires_confirmation: bool = True,
    status: str = "proposed",
) -> dict[str, Any]:
    now = utc_now_iso()
    normalized_type = normalize_action_type(action_type)
    action = {
        "id": _new_id(),
        "type": normalized_type,
        "label": action_label(normalized_type),
        "title": (title or action_label(normalized_type)).strip(),
        "description": (description or "").strip(),
        "payload": payload or {},
        "source": source or {},
        "status": normalize_action_status(status),
        "requires_confirmation": requires_confirmation,
        "created_at": now,
        "updated_at": now,
        "result": None,
        "error": None,
    }
    actions = _all_actions()
    actions.insert(0, action)
    _save_actions(actions)
    return action


def update_action(action_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    actions = _all_actions()
    for item in actions:
        if item.get("id") != action_id:
            continue
        for key in ("title", "description", "payload", "source", "status", "result", "error"):
            if key in patch:
                item[key] = patch[key]
        item["status"] = normalize_action_status(item.get("status"))
        item["updated_at"] = utc_now_iso()
        _save_actions(actions)
        return item
    return None


def cancel_action(action_id: str) -> dict[str, Any] | None:
    return update_action(action_id, {"status": "canceled"})
