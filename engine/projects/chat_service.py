"""Project-scoped chat orchestration."""

from __future__ import annotations

import logging
from typing import Any

from engine.assistant import learning_profiles, memory, personal_context
from engine.assistant.prompting import build_project_assistant_prompts, sanitize_mode
from engine.assistant.providers import (
    AssistantConfigurationError,
    AssistantGenerationError,
    generate_chat_response,
    get_assistant_status,
)
from engine.projects import store
from engine.projects.context_engine import build_project_context_bundle, bundle_to_prompt_context
from engine.projects.obsidian_project_writer import mirror_project_conversation
from engine.storage import conversation_store

logger = logging.getLogger("zayn.projects.chat")


class ProjectChatError(Exception):
    pass


def safe_project_context_trace(bundle_trace: dict[str, Any], *, recent_message_count: int = 0) -> dict[str, Any]:
    return {
        "router_intents": ["project_chat"],
        "included_context": {
            "project_instructions": bool(bundle_trace.get("project_instructions_used")),
            "working_memory": bool(bundle_trace.get("project_working_memory_used")),
            "project_sources": bool(bundle_trace.get("project_sources_count")),
            "context_pack": bool(bundle_trace.get("context_pack_used")),
            "project_notes": bool(bundle_trace.get("project_note_snippets_count")),
            "document_segments": bool(bundle_trace.get("source_segments_count")),
            "universal_knowledge": bool(bundle_trace.get("knowledge_notes_count")),
            "selected_context": bool(bundle_trace.get("selected_context_used")),
        },
        "scope": "project",
        "project_id": bundle_trace.get("project_id", ""),
        "project_title": bundle_trace.get("project_title", ""),
        "project_instructions_used": bool(bundle_trace.get("project_instructions_used")),
        "project_working_memory_used": bool(bundle_trace.get("project_working_memory_used")),
        "project_sources_count": int(bundle_trace.get("project_sources_count") or 0),
        "active_question": bundle_trace.get("active_question", ""),
        "accepted_memory_count": int(bundle_trace.get("accepted_memory_count") or 0),
        "context_pack_used": bool(bundle_trace.get("context_pack_used")),
        "active_document_id": bundle_trace.get("active_document_id", ""),
        "active_source_title": bundle_trace.get("active_source_title", ""),
        "project_note_snippets_count": int(bundle_trace.get("project_note_snippets_count") or 0),
        "source_segments_count": int(bundle_trace.get("source_segments_count") or 0),
        "knowledge_notes_count": int(bundle_trace.get("knowledge_notes_count") or 0),
        "selected_context_used": bool(bundle_trace.get("selected_context_used")),
        "recent_message_count": recent_message_count,
        "context_sources": bundle_trace.get("context_sources") or [],
    }


async def ask_project(
    *,
    project_id: str,
    question: str,
    conversation_id: str | None = None,
    mode: str = "ask",
    active_document_id: str | None = None,
    selected_context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    if not question.strip():
        raise ProjectChatError("A message is required.")

    project = store.get_project(project_id)
    if not project:
        raise ProjectChatError(f"Project not found: {project_id}")

    if active_document_id and active_document_id not in project.source_ids:
        raise ProjectChatError("Active document is not linked to this project.")

    status = get_assistant_status()
    if not status["configured"]:
        raise AssistantConfigurationError({
            "status": "error",
            "provider": status.get("provider"),
            "model": status.get("model"),
            "message": status.get("reason") or "Zayn assistant is not configured.",
            "hint": "Open Settings -> Assistant and add an API key and model.",
        })

    clean_mode = sanitize_mode(mode)
    conversation = conversation_store.get_or_create_project_conversation(
        project_id,
        conversation_id,
        active_document_id=active_document_id,
    )
    if active_document_id:
        conversation["active_document_id"] = active_document_id
        conversation_store.save_conversation(conversation)

    personal_context_content, _ = personal_context.load_personal_context()
    profile_id, profile_content, _profile_path = learning_profiles.load_profile(
        learning_profiles.default_profile_id()
    )
    context_bundle = build_project_context_bundle(
        project_id=project_id,
        user_message=question,
        active_document_id=active_document_id,
        selected_context=selected_context,
        conversation_id=conversation["id"],
    )
    project_context_text = bundle_to_prompt_context(context_bundle)
    recent = conversation.get("messages", [])[-memory.RECENT_MESSAGE_LIMIT:]
    context_trace = safe_project_context_trace(context_bundle.trace, recent_message_count=len(recent))

    clean_mode, system_prompt, user_prompt = build_project_assistant_prompts(
        mode=clean_mode,
        project_title=project.title,
        project_context_text=project_context_text,
        question=question,
        conversation_history=recent,
        conversation_summary=conversation.get("summary") or "",
        learning_profile_id=profile_id,
        learning_profile_content=profile_content,
        personal_context_content=personal_context_content,
        selected_context=selected_context,
    )

    user_metadata: dict[str, Any] = {
        "scope": "project",
        "project_id": project_id,
        "active_document_id": active_document_id,
        "learning_profile": profile_id,
    }
    if selected_context:
        user_metadata["selected_context"] = selected_context

    user_message = conversation_store.append_message(
        conversation_store.project_scope_id(project_id),
        conversation["id"],
        role="user",
        content=question,
        mode=clean_mode,
        provider=status["provider"],
        model=status["model"],
        metadata=user_metadata,
        scope="project",
        project_id=project_id,
    )

    try:
        answer = await generate_chat_response(system_prompt, user_prompt)
    except AssistantConfigurationError:
        raise
    except AssistantGenerationError:
        raise

    assistant_message = conversation_store.append_message(
        conversation_store.project_scope_id(project_id),
        conversation["id"],
        role="assistant",
        content=answer,
        mode=clean_mode,
        provider=status["provider"],
        model=status["model"],
        metadata={
            "scope": "project",
            "project_id": project_id,
            "active_document_id": active_document_id,
            "learning_profile": profile_id,
            "context_trace": context_trace,
        },
        scope="project",
        project_id=project_id,
    )

    conversation = conversation_store.get_project_conversation(project_id, conversation["id"])
    try:
        conversation = await memory.summarize_conversation(conversation, force=False)
    except Exception:  # noqa: BLE001
        logger.exception("Failed to update project conversation memory")
    try:
        mirror_project_conversation(project, conversation)
    except Exception:  # noqa: BLE001
        logger.exception("Failed to mirror project conversation")

    return {
        "status": "ok",
        "answer": answer,
        "mode": clean_mode,
        "scope": "project",
        "project_id": project_id,
        "active_document_id": active_document_id,
        "conversation_id": conversation["id"],
        "conversation": conversation,
        "messages": conversation.get("messages", []),
        "user_message": user_message,
        "assistant_message": assistant_message,
        "summary": conversation.get("summary") or "",
        "summary_updated_at": conversation.get("summary_updated_at"),
        "learning_profile": profile_id,
        "context_segment_ids": [],
        "retrieval_used": bool(context_trace["source_segments_count"] or context_trace["project_note_snippets_count"] or context_trace["knowledge_notes_count"]),
        "retrieved_segment_ids": [],
        "proposed_actions": [],
        "router_intents": ["project_chat"],
        "context_trace": context_trace,
        "provider": status["provider"],
        "model": status["model"],
    }
