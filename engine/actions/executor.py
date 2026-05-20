"""Execute confirmed local Zayn actions."""

from __future__ import annotations

from typing import Any

from engine.storage import artifact_store, learning_trace_store, task_store


def execute_action(action: dict[str, Any]) -> dict[str, Any]:
    action_type = action.get("type")
    payload = action.get("payload") or {}
    source = action.get("source") or {}
    document_id = payload.get("document_id") or source.get("document_id")
    conversation_id = payload.get("conversation_id") or source.get("conversation_id")
    source_message_ids = payload.get("source_message_ids") or source.get("source_message_ids") or []

    if action_type in {"create_task", "create_follow_up"}:
        task = task_store.create_task(
            title=payload.get("title") or action.get("title") or "Untitled task",
            description=payload.get("description") or action.get("description") or "",
            kind="follow_up" if action_type == "create_follow_up" else payload.get("kind", "task"),
            priority=payload.get("priority", "normal"),
            due_date=payload.get("due_date"),
            reminder_at=payload.get("reminder_at"),
            document_id=document_id,
            conversation_id=conversation_id,
            source_message_ids=source_message_ids,
            tags=payload.get("tags") or [],
            metadata=payload.get("metadata") or {"created_from_action": action.get("id")},
        )
        return {"task": task}

    if action_type in {"save_note", "save_artifact"}:
        if not document_id:
            raise ValueError("document_id is required to save an artifact.")
        artifact = artifact_store.create_artifact(
            document_id=document_id,
            conversation_id=conversation_id,
            artifact_type="note" if action_type == "save_note" else payload.get("type", "other"),
            title=payload.get("title") or action.get("title"),
            content_markdown=payload.get("content_markdown") or action.get("description") or "",
            source_message_ids=source_message_ids,
            metadata=payload.get("metadata") or {"created_from_action": action.get("id")},
        )
        return {"artifact": artifact}

    if action_type == "create_weak_point":
        if not document_id:
            raise ValueError("document_id is required to create a weak point.")
        weak_point = learning_trace_store.create_weak_point(
            document_id,
            title=payload.get("title") or action.get("title") or "Weak point",
            description=payload.get("description") or action.get("description") or "",
            source_conversation_id=conversation_id,
            source_message_ids=source_message_ids,
            source_segment_ids=payload.get("source_segment_ids") or [],
            learning_profile=payload.get("learning_profile"),
            mastery=payload.get("mastery", "new"),
            tags=payload.get("tags") or ["from_action"],
        )
        return {"weak_point": weak_point}

    if action_type == "create_drill_item":
        if not document_id:
            raise ValueError("document_id is required to create a drill item.")
        drill = learning_trace_store.create_drill_item(
            document_id,
            weak_point_id=payload.get("weak_point_id"),
            question=payload.get("question") or action.get("title") or "Practice this idea.",
            expected_answer=payload.get("expected_answer") or action.get("description") or "",
        )
        return {"drill_item": drill}

    raise ValueError(f"Unsupported action type: {action_type}")

