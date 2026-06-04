"""Local sanitized assistant action history and permission settings."""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from engine.paths import DATA_DIR

ACTIONS_DIR = DATA_DIR / "actions"
HISTORY_PATH = ACTIONS_DIR / "action_history.json"
PERMISSIONS_PATH = ACTIONS_DIR / "action_permissions.json"

MAX_HISTORY_RECORDS = 200
MAX_TEXT_PREVIEW_CHARS = 220

DEFAULT_PERMISSION_SETTINGS: dict[str, Any] = {
    "readOnlyAutoRun": True,
    "navigationAutoRun": True,
    "ttsRequiresConfirmation": True,
    "localTaskWritesRequireConfirmation": True,
    "obsidianWritesRequireApply": True,
    "projectMemoryRequiresConfirmation": True,
    "externalActionsEnabled": False,
    "voiceTranscriptRequiresPreview": True,
    "storeActionHistory": True,
    "storeCommandTextPreview": True,
    "storeFullVoiceTranscript": False,
}

LOCKED_PERMISSION_SETTINGS: dict[str, bool] = {
    "localTaskWritesRequireConfirmation": True,
    "obsidianWritesRequireApply": True,
    "projectMemoryRequiresConfirmation": True,
    "externalActionsEnabled": False,
    "voiceTranscriptRequiresPreview": True,
    "storeFullVoiceTranscript": False,
}

SECRET_PATTERNS = [
    re.compile(r"sk-[A-Za-z0-9_\-]{12,}"),
    re.compile(r"(?i)bearer\s+[A-Za-z0-9_\-\.]{12,}"),
    re.compile(r"(?i)(api[_-]?key|token|secret)\s*[:=]\s*['\"]?[^'\"\s]{8,}"),
]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _new_id() -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"hist_{stamp}_{uuid.uuid4().hex[:6]}"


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


def redact_text(value: Any, limit: int = MAX_TEXT_PREVIEW_CHARS) -> str:
    if value is None:
        return ""
    text = str(value).strip()
    for pattern in SECRET_PATTERNS:
        text = pattern.sub("[redacted]", text)
    if len(text) > limit:
        text = text[:limit].rstrip() + "..."
    return text


def locked_rules() -> list[dict[str, Any]]:
    return [
        {
            "key": "voiceTranscriptRequiresPreview",
            "label": "Voice transcripts require preview",
            "value": True,
            "locked": True,
        },
        {
            "key": "localTaskWritesRequireConfirmation",
            "label": "Task creation requires confirmation",
            "value": True,
            "locked": True,
        },
        {
            "key": "obsidianWritesRequireApply",
            "label": "Obsidian writes require preview/apply",
            "value": True,
            "locked": True,
        },
        {
            "key": "projectMemoryRequiresConfirmation",
            "label": "Project memory requires confirmation",
            "value": True,
            "locked": True,
        },
        {
            "key": "externalActionsEnabled",
            "label": "Email, calendar, browser, screen, and external app control are disabled",
            "value": False,
            "locked": True,
        },
        {
            "key": "storeFullVoiceTranscript",
            "label": "Full voice transcript storage is off",
            "value": False,
            "locked": True,
        },
    ]


def get_permission_settings() -> dict[str, Any]:
    stored = _read_json(PERMISSIONS_PATH, {})
    permissions = dict(DEFAULT_PERMISSION_SETTINGS)
    if isinstance(stored, dict):
        for key, value in stored.items():
            if key in permissions and isinstance(value, bool):
                permissions[key] = value
    permissions.update(LOCKED_PERMISSION_SETTINGS)
    return permissions


def save_permission_settings(payload: dict[str, Any]) -> dict[str, Any]:
    current = get_permission_settings()
    for key, value in payload.items():
        if key not in current or key in LOCKED_PERMISSION_SETTINGS:
            continue
        if isinstance(value, bool):
            current[key] = value
    current.update(LOCKED_PERMISSION_SETTINGS)
    _write_json(PERMISSIONS_PATH, current)
    return current


def _history() -> list[dict[str, Any]]:
    data = _read_json(HISTORY_PATH, [])
    return data if isinstance(data, list) else []


def list_history(limit: int = 50) -> list[dict[str, Any]]:
    safe_limit = max(1, min(limit, MAX_HISTORY_RECORDS))
    return _history()[:safe_limit]


def clear_history() -> dict[str, Any]:
    count = len(_history())
    _write_json(HISTORY_PATH, [])
    return {"cleared": count}


def sanitize_record(payload: dict[str, Any]) -> dict[str, Any]:
    permissions = get_permission_settings()
    now = utc_now_iso()
    record = {
        "id": payload.get("id") or _new_id(),
        "planId": redact_text(payload.get("planId"), 120),
        "actionId": redact_text(payload.get("actionId"), 120),
        "actionTitle": redact_text(payload.get("actionTitle") or payload.get("title"), 160),
        "source": redact_text(payload.get("source"), 40) or "system",
        "surface": redact_text(payload.get("surface"), 40),
        "safety": redact_text(payload.get("safety"), 60),
        "decision": redact_text(payload.get("decision"), 80),
        "status": redact_text(payload.get("status"), 40) or "planned",
        "summary": redact_text(payload.get("summary"), 180),
        "createdAt": redact_text(payload.get("createdAt"), 80) or now,
        "completedAt": redact_text(payload.get("completedAt"), 80),
        "requiresConfirmation": bool(payload.get("requiresConfirmation")),
        "blockedReason": redact_text(payload.get("blockedReason"), 180),
    }
    if permissions.get("storeCommandTextPreview", True):
        record["userInputPreview"] = redact_text(payload.get("userInputPreview"), 160)
    else:
        record["userInputPreview"] = ""
    record["resultPreview"] = redact_text(payload.get("resultPreview"), 180)
    return record


def append_history(payload: dict[str, Any]) -> dict[str, Any]:
    if not get_permission_settings().get("storeActionHistory", True):
        return {"stored": False, "record": None}
    record = sanitize_record(payload)
    history = _history()
    history.insert(0, record)
    _write_json(HISTORY_PATH, history[:MAX_HISTORY_RECORDS])
    return {"stored": True, "record": record}

