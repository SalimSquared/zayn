"""Document-scoped conversation storage for Zayn.

Conversations are local JSON files under the canonical App Support data dir:

    data/conversations/{document_id}/conversations.json
    data/conversations/{document_id}/{conversation_id}.json
"""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from engine.paths import DATA_DIR

CONVERSATIONS_DIR = DATA_DIR / "conversations"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _conversation_id() -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"conv_{stamp}_{uuid.uuid4().hex[:6]}"


def _message_id() -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"msg_{stamp}_{uuid.uuid4().hex[:6]}"


def _safe_scope_id(value: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]", "_", value)


def project_scope_id(project_id: str) -> str:
    return f"project__{_safe_scope_id(project_id)}"


def document_dir(document_id: str) -> Path:
    safe_id = _safe_scope_id(document_id)
    return CONVERSATIONS_DIR / safe_id


def index_path(document_id: str) -> Path:
    return document_dir(document_id) / "conversations.json"


def conversation_path(document_id: str, conversation_id: str) -> Path:
    safe_id = re.sub(r"[^A-Za-z0-9_.-]", "_", conversation_id)
    return document_dir(document_id) / f"{safe_id}.json"


def ensure_document_dir(document_id: str) -> None:
    document_dir(document_id).mkdir(parents=True, exist_ok=True)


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


def _read_index(document_id: str) -> list[dict[str, Any]]:
    data = _read_json(index_path(document_id), [])
    return data if isinstance(data, list) else []


def _write_index(document_id: str, conversations: list[dict[str, Any]]) -> None:
    conversations.sort(key=lambda c: c.get("updated_at", ""), reverse=True)
    _write_json(index_path(document_id), conversations)


def _metadata(conversation: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": conversation["id"],
        "document_id": conversation["document_id"],
        "scope": conversation.get("scope") or "document",
        "project_id": conversation.get("project_id"),
        "active_document_id": conversation.get("active_document_id"),
        "title": conversation.get("title") or "New chat",
        "created_at": conversation["created_at"],
        "updated_at": conversation["updated_at"],
        "summary": conversation.get("summary"),
        "summary_updated_at": conversation.get("summary_updated_at"),
        "memory_items": conversation.get("memory_items") or [],
        "last_summarized_message_id": conversation.get("last_summarized_message_id"),
        "last_summarized_at": conversation.get("last_summarized_at"),
        "metadata": conversation.get("metadata") or {},
        "message_count": len(conversation.get("messages") or []),
    }


def title_from_message(message: str) -> str:
    words = re.sub(r"\s+", " ", message.strip()).split()
    if not words:
        return "New chat"
    title = " ".join(words[:8])
    if len(title) > 60:
        title = title[:57].rstrip() + "..."
    return title


def list_conversations(document_id: str, ensure_default: bool = True) -> list[dict[str, Any]]:
    ensure_document_dir(document_id)
    conversations = _read_index(document_id)
    if ensure_default and not conversations:
        create_conversation(document_id)
        conversations = _read_index(document_id)
    return conversations


def list_project_conversations(project_id: str, ensure_default: bool = False) -> list[dict[str, Any]]:
    return list_conversations(project_scope_id(project_id), ensure_default=ensure_default)


def create_conversation(
    document_id: str,
    title: str | None = None,
    metadata: dict[str, Any] | None = None,
    scope: str = "document",
    project_id: str | None = None,
    active_document_id: str | None = None,
) -> dict[str, Any]:
    now = utc_now_iso()
    conversation = {
        "id": _conversation_id(),
        "document_id": document_id,
        "scope": scope,
        "project_id": project_id,
        "active_document_id": active_document_id,
        "title": title or "New chat",
        "created_at": now,
        "updated_at": now,
        "summary": None,
        "summary_updated_at": None,
        "memory_items": [],
        "last_summarized_message_id": None,
        "last_summarized_at": None,
        "metadata": metadata or {},
        "messages": [],
    }
    ensure_document_dir(document_id)
    _write_json(conversation_path(document_id, conversation["id"]), conversation)
    conversations = _read_index(document_id)
    conversations.append(_metadata(conversation))
    _write_index(document_id, conversations)
    return conversation


def create_project_conversation(
    project_id: str,
    title: str | None = None,
    active_document_id: str | None = None,
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return create_conversation(
        project_scope_id(project_id),
        title=title,
        metadata=metadata,
        scope="project",
        project_id=project_id,
        active_document_id=active_document_id,
    )


def get_conversation(document_id: str, conversation_id: str) -> dict[str, Any] | None:
    data = _read_json(conversation_path(document_id, conversation_id), None)
    if not isinstance(data, dict):
        return None
    if data.get("document_id") != document_id:
        return None
    data.setdefault("messages", [])
    data.setdefault("scope", "document")
    data.setdefault("project_id", None)
    data.setdefault("active_document_id", None)
    data.setdefault("summary", None)
    data.setdefault("summary_updated_at", None)
    data.setdefault("memory_items", [])
    data.setdefault("last_summarized_message_id", None)
    data.setdefault("last_summarized_at", None)
    return data


def get_project_conversation(project_id: str, conversation_id: str) -> dict[str, Any] | None:
    conversation = get_conversation(project_scope_id(project_id), conversation_id)
    if not conversation:
        return None
    if conversation.get("scope") != "project" or conversation.get("project_id") != project_id:
        return None
    return conversation


def get_or_create_conversation(
    document_id: str,
    conversation_id: str | None = None,
) -> dict[str, Any]:
    if conversation_id:
        existing = get_conversation(document_id, conversation_id)
        if existing:
            return existing
    conversations = list_conversations(document_id, ensure_default=True)
    if conversations:
        existing = get_conversation(document_id, conversations[0]["id"])
        if existing:
            return existing
    return create_conversation(document_id)


def get_or_create_project_conversation(
    project_id: str,
    conversation_id: str | None = None,
    active_document_id: str | None = None,
) -> dict[str, Any]:
    if conversation_id:
        existing = get_project_conversation(project_id, conversation_id)
        if existing:
            return existing
    conversations = list_project_conversations(project_id, ensure_default=False)
    if conversations:
        existing = get_project_conversation(project_id, conversations[0]["id"])
        if existing:
            return existing
    return create_project_conversation(project_id, active_document_id=active_document_id)


def save_conversation(conversation: dict[str, Any]) -> dict[str, Any]:
    conversation["updated_at"] = conversation.get("updated_at") or utc_now_iso()
    _write_json(conversation_path(conversation["document_id"], conversation["id"]), conversation)
    conversations = [
        item for item in _read_index(conversation["document_id"])
        if item.get("id") != conversation["id"]
    ]
    conversations.append(_metadata(conversation))
    _write_index(conversation["document_id"], conversations)
    return conversation


def rename_conversation(
    document_id: str,
    conversation_id: str,
    title: str,
) -> dict[str, Any] | None:
    conversation = get_conversation(document_id, conversation_id)
    if not conversation:
        return None
    conversation["title"] = title.strip() or "New chat"
    conversation["updated_at"] = utc_now_iso()
    return save_conversation(conversation)


def rename_project_conversation(
    project_id: str,
    conversation_id: str,
    title: str,
) -> dict[str, Any] | None:
    return rename_conversation(project_scope_id(project_id), conversation_id, title)


def delete_project_conversation(project_id: str, conversation_id: str) -> bool:
    return delete_conversation(project_scope_id(project_id), conversation_id)


def delete_conversation(document_id: str, conversation_id: str) -> bool:
    path = conversation_path(document_id, conversation_id)
    file_existed = path.exists()
    if file_existed:
        path.unlink()
    conversations = _read_index(document_id)
    next_conversations = [item for item in conversations if item.get("id") != conversation_id]
    in_index = len(next_conversations) != len(conversations)
    _write_index(document_id, next_conversations)
    # Return True if either the file or the index entry was found and removed.
    return file_existed or in_index


def append_message(
    document_id: str,
    conversation_id: str,
    *,
    role: str,
    content: str,
    mode: str = "ask",
    active_segment_id: str | None = None,
    context_segment_ids: list[str] | None = None,
    provider: str | None = None,
    model: str | None = None,
    metadata: dict[str, Any] | None = None,
    scope: str | None = None,
    project_id: str | None = None,
) -> dict[str, Any]:
    conversation = get_or_create_conversation(document_id, conversation_id)
    now = utc_now_iso()
    message = {
        "id": _message_id(),
        "conversation_id": conversation["id"],
        "document_id": document_id,
        "scope": scope or conversation.get("scope") or "document",
        "project_id": project_id if project_id is not None else conversation.get("project_id"),
        "role": role,
        "mode": mode,
        "content": content,
        "active_segment_id": active_segment_id,
        "context_segment_ids": context_segment_ids or [],
        "provider": provider,
        "model": model,
        "metadata": metadata or {},
        "created_at": now,
    }
    conversation.setdefault("messages", []).append(message)
    if role == "user" and (not conversation.get("title") or conversation["title"] == "New chat"):
        conversation["title"] = title_from_message(content)
    conversation["updated_at"] = now
    save_conversation(conversation)
    return message


def recent_messages(
    document_id: str,
    conversation_id: str,
    limit: int = 10,
) -> list[dict[str, Any]]:
    conversation = get_conversation(document_id, conversation_id)
    if not conversation:
        return []
    return conversation.get("messages", [])[-limit:]


def update_conversation_summary(
    document_id: str,
    conversation_id: str,
    *,
    summary: str,
    memory_items: list[dict[str, Any]] | None = None,
) -> dict[str, Any] | None:
    conversation = get_conversation(document_id, conversation_id)
    if not conversation:
        return None
    now = utc_now_iso()
    messages = conversation.get("messages") or []
    conversation["summary"] = summary.strip()
    conversation["summary_updated_at"] = now
    conversation["last_summarized_at"] = now
    conversation["last_summarized_message_id"] = messages[-1]["id"] if messages else None
    if memory_items is not None:
        conversation["memory_items"] = memory_items
    return save_conversation(conversation)


def needs_summary(conversation: dict[str, Any], threshold: int = 12) -> bool:
    messages = conversation.get("messages") or []
    if len(messages) < threshold:
        return False
    last_id = messages[-1].get("id") if messages else None
    return bool(last_id and conversation.get("last_summarized_message_id") != last_id)
