"""Assistant API routes.

  GET  /assistant/status                  check configuration
  POST /documents/{document_id}/ask       ask the assistant a question
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Body, HTTPException
from pydantic import BaseModel

from engine.storage import document_store
from engine.db import repository
from engine.storage import action_store, conversation_store, learning_trace_store, obsidian_workspace
from engine.assistant import learning_profiles, memory, personal_context
from engine.assistant.router import build_context_bundle
from engine.assistant.providers import get_assistant_status, generate_chat_response, AssistantConfigurationError, AssistantGenerationError
from engine.assistant.document_context import build_document_context
from engine.assistant.prompting import build_assistant_prompts, sanitize_mode

logger = logging.getLogger("zayn.assistant")

router = APIRouter(tags=["assistant"])


def _assistant_http_error(exc: Exception, status_code: int) -> HTTPException:
    detail = getattr(exc, "detail", None)
    return HTTPException(
        status_code=status_code,
        detail=detail if isinstance(detail, dict) else str(exc),
    )

class SelectedContextModel(BaseModel):
    type: str = "reader_selection"
    text: str = ""
    document_id: str = ""
    segment_ids: list[str] = []
    page_start: int | None = None
    page_end: int | None = None
    block_ids: list[str] = []
    char_count: int = 0
    source_label: str = "Selected passage"

class AskRequest(BaseModel):
    question: str | None = None
    active_segment_id: str | None = None
    mode: str = "ask"
    conversation_id: str | None = None
    selected_context: SelectedContextModel | None = None

class GeneralAskRequest(BaseModel):
    question: str

class ConversationCreateRequest(BaseModel):
    title: str | None = None

class ConversationPatchRequest(BaseModel):
    title: str | None = None

class LearningProfilePatchRequest(BaseModel):
    learning_profile: str | None = None
    default_learning_profile: str | None = None
    deep_learning_path: str | None = None
    academic_study_path: str | None = None

class PersonalContextPatchRequest(BaseModel):
    enabled: bool | None = None
    working_with_salim_path: str | None = None

class ConversationSummaryPatchRequest(BaseModel):
    force: bool = True

@router.get("/assistant/status")
def assistant_status() -> dict:
    """Return the configuration status of the LLM assistant."""
    return get_assistant_status()

@router.post("/assistant/ask")
async def ask_general_assistant(payload: GeneralAskRequest) -> dict:
    """Answer a general read-only Ask Zayn question without executing actions."""
    question = (payload.question or "").strip()
    if not question:
        raise HTTPException(status_code=400, detail="A question is required.")
    if len(question) > 2000:
        raise HTTPException(status_code=400, detail="Question is too long for a quick Ask Zayn answer.")
    status = get_assistant_status()
    if not status["configured"]:
        raise HTTPException(status_code=400, detail=status["reason"])
    system_prompt = (
        "You are Zayn, a local-first personal assistant OS. Answer concisely. "
        "Do not claim to access documents, projects, calendars, mail, browser, "
        "Obsidian, or private files unless the user provided that content in "
        "the prompt. Do not execute actions or imply that anything was written."
    )
    try:
        answer = await generate_chat_response(system_prompt, question)
    except AssistantConfigurationError as exc:
        raise _assistant_http_error(exc, 400) from exc
    except AssistantGenerationError as exc:
        raise _assistant_http_error(exc, 502) from exc
    return {
        "status": "ok",
        "answer": answer,
        "provider": status["provider"],
        "model": status["model"],
    }

@router.get("/assistant/learning-profiles/status")
def learning_profile_status() -> dict:
    """Return profile discovery status without exposing full profile content."""
    return learning_profiles.profiles_status()

@router.patch("/assistant/learning-profiles/settings")
def patch_learning_profile_settings(payload: LearningProfilePatchRequest) -> dict:
    return learning_profiles.update_profile_settings(payload.model_dump(exclude_none=True))

@router.get("/assistant/personal-context/status")
def get_personal_context_status() -> dict:
    """Return personal-context discovery status without exposing file content."""
    return personal_context.personal_context_status()

@router.patch("/assistant/personal-context/settings")
def patch_personal_context_settings(payload: PersonalContextPatchRequest) -> dict:
    return personal_context.update_personal_context_settings(payload.model_dump(exclude_none=True))

@router.get("/documents/{document_id}/learning-profile")
def get_document_learning_profile(document_id: str) -> dict:
    _document_or_404(document_id)
    return learning_profiles.document_profile_status(document_id)

@router.patch("/documents/{document_id}/learning-profile")
def patch_document_learning_profile(
    document_id: str,
    payload: LearningProfilePatchRequest,
) -> dict:
    _document_or_404(document_id)
    if not payload.learning_profile:
        raise HTTPException(status_code=400, detail="learning_profile is required.")
    learning_profiles.set_document_profile_id(document_id, payload.learning_profile)
    return learning_profiles.document_profile_status(document_id)

@router.get("/documents/{document_id}/assistant/messages")
def get_assistant_messages(document_id: str) -> list[dict]:
    """Return chronological message history for a document."""
    if not document_store.get_manifest_entry(document_id):
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    return repository.get_assistant_messages(document_id)

def _document_or_404(document_id: str) -> dict:
    entry = document_store.get_manifest_entry(document_id)
    if entry is None:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    return entry

def _mirror_if_enabled(document: dict, conversation: dict) -> None:
    try:
        doc = dict(document)
        doc["learning_profile"] = conversation.get("metadata", {}).get("learning_profile", "")
        obsidian_workspace.mirror_conversation(doc, conversation)
        workspace = memory.build_workspace_memory(conversation["document_id"])
        obsidian_workspace.mirror_workspace_memory(doc, workspace)
    except Exception:  # noqa: BLE001
        logger.exception("Failed to mirror conversation to Obsidian")


def _task_title_from_text(text: str) -> str:
    cleaned = " ".join(text.replace("\n", " ").split())
    lowered = cleaned.lower()
    for prefix in ("i need to ", "i should ", "remind me to ", "make this a task", "save this as something to do"):
        if lowered.startswith(prefix):
            cleaned = cleaned[len(prefix):].strip(" .")
            break
    return (cleaned[:70].strip() or "Follow up on this")


def _propose_local_action_from_message(
    *,
    text: str,
    document_id: str,
    conversation_id: str,
    user_message_id: str,
) -> dict | None:
    lowered = text.lower()
    if "calendar" in lowered or "schedule" in lowered or "study block" in lowered:
        title = _task_title_from_text(text)
        return action_store.create_action(
            action_type="create_calendar_event",
            title=title,
            description=f"Create an Apple Calendar event after confirmation: {text.strip()}",
            payload={
                "title": title,
                "notes": text.strip(),
                "document_id": document_id,
                "conversation_id": conversation_id,
                "source_message_ids": [user_message_id],
            },
            source={
                "document_id": document_id,
                "conversation_id": conversation_id,
                "source_message_ids": [user_message_id],
            },
            requires_confirmation=True,
        )
    if "remind me" in lowered or "apple reminder" in lowered or "add this to reminders" in lowered or "create a reminder" in lowered:
        title = _task_title_from_text(text)
        return action_store.create_action(
            action_type="create_apple_reminder",
            title=title,
            description=f"Create an Apple Reminder after confirmation: {text.strip()}",
            payload={
                "title": title,
                "notes": text.strip(),
                "document_id": document_id,
                "conversation_id": conversation_id,
                "source_message_ids": [user_message_id],
            },
            source={
                "document_id": document_id,
                "conversation_id": conversation_id,
                "source_message_ids": [user_message_id],
            },
            requires_confirmation=True,
        )
    task_markers = (
        "i need to",
        "i should",
        "remind me",
        "make this a task",
        "save this as something to do",
        "turn this into next steps",
    )
    follow_up_markers = ("follow up", "follow-up", "check back", "remind me")
    if not any(marker in lowered for marker in task_markers + follow_up_markers):
        return None

    action_type = "create_follow_up" if any(marker in lowered for marker in follow_up_markers) else "create_task"
    title = _task_title_from_text(text)
    description = f"Created from a Zayn conversation: {text.strip()}"
    return action_store.create_action(
        action_type=action_type,
        title=title,
        description=description,
        payload={
            "title": title,
            "description": description,
            "priority": "normal",
            "document_id": document_id,
            "conversation_id": conversation_id,
            "source_message_ids": [user_message_id],
            "tags": ["from_zayn"],
        },
        source={
            "document_id": document_id,
            "conversation_id": conversation_id,
            "source_message_ids": [user_message_id],
        },
        requires_confirmation=True,
    )

def _safe_context_trace(
    context_bundle: dict,
    *,
    included_ids: list[str],
    profile_id: str,
    document_context_result: object | None = None,
) -> dict:
    obsidian_results = context_bundle.get("obsidian_search_results") or []
    tasks = context_bundle.get("tasks") or []
    weak_points = context_bundle.get("weak_points") or []
    drill_items = context_bundle.get("drill_items") or []
    trace = {
        "router_intents": context_bundle.get("intents") or [],
        "included_context": {
            "document": bool(included_ids),
            "thread_memory": bool(context_bundle.get("conversation_summary")),
            "personal_context": bool(context_bundle.get("personal_context")),
            "learning_profile": bool(context_bundle.get("learning_profile_content")),
            "tasks": bool(tasks),
            "weak_points": bool(weak_points),
            "drills": bool(drill_items),
            "briefing": bool(context_bundle.get("briefing_context")),
            "obsidian_search": bool(obsidian_results or context_bundle.get("obsidian_search_error")),
        },
        "document_context_count": len(included_ids),
        "recent_message_count": len(context_bundle.get("recent_messages") or []),
        "personal_context_used": bool(context_bundle.get("personal_context")),
        "learning_profile_id": profile_id,
        "tasks_included_count": len(tasks),
        "weak_points_included_count": len(weak_points),
        "drill_items_included_count": len(drill_items),
        "briefing_context_included": bool(context_bundle.get("briefing_context")),
        "activity_context_included": bool(context_bundle.get("activity_context")),
        "activity_events_included_count": len(context_bundle.get("activity_context") or []),
        "apple_calendar_events_count": len(context_bundle.get("apple_calendar_events") or []),
        "apple_reminders_count": len(context_bundle.get("apple_reminders") or []),
        "obsidian_search_results_count": len(obsidian_results),
        "obsidian_search_error": bool(context_bundle.get("obsidian_search_error")),
        "proposed_actions_count": len(context_bundle.get("proposed_action_types") or []),
    }
    if document_context_result is not None:
        coverage = getattr(document_context_result, "coverage", {}) or {}
        trace.update({
            "document_context_strategy": getattr(document_context_result, "strategy", "specific"),
            "document_context_reason": getattr(document_context_result, "reason", ""),
            "document_coverage": {
                "page_count": coverage.get("page_count", 0),
                "parsed_page_count": coverage.get("parsed_page_count", 0),
                "coverage_percent": coverage.get("coverage_percent", 0),
                "is_fully_parsed": coverage.get("is_fully_parsed", False),
                "import_mode": coverage.get("import_mode", "normal"),
                "total_sections": coverage.get("total_sections", 0),
                "parsed_sections_count": coverage.get("parsed_sections_count", 0),
            },
            "section_summary_count": getattr(document_context_result, "section_summary_count", 0),
            "supporting_segment_count": getattr(document_context_result, "supporting_segment_count", 0),
            "low_information_context": getattr(document_context_result, "low_information_context", False),
        })
    return trace

@router.get("/documents/{document_id}/conversations")
def list_document_conversations(document_id: str) -> dict:
    """List conversations for one document."""
    _document_or_404(document_id)
    return {
        "document_id": document_id,
        "conversations": conversation_store.list_conversations(document_id),
    }

@router.post("/documents/{document_id}/conversations")
def create_document_conversation(
    document_id: str,
    payload: ConversationCreateRequest = Body(default=ConversationCreateRequest()),
) -> dict:
    """Create a new empty conversation for one document."""
    document = _document_or_404(document_id)
    conversation = conversation_store.create_conversation(document_id, title=payload.title)
    _mirror_if_enabled(document, conversation)
    return {"status": "ok", "conversation": conversation}

@router.get("/documents/{document_id}/conversations/{conversation_id}")
def get_document_conversation(document_id: str, conversation_id: str) -> dict:
    _document_or_404(document_id)
    conversation = conversation_store.get_conversation(document_id, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return conversation

@router.patch("/documents/{document_id}/conversations/{conversation_id}")
def update_document_conversation(
    document_id: str,
    conversation_id: str,
    payload: ConversationPatchRequest,
) -> dict:
    document = _document_or_404(document_id)
    if payload.title is None:
        raise HTTPException(status_code=400, detail="No conversation changes provided.")
    conversation = conversation_store.rename_conversation(
        document_id,
        conversation_id,
        payload.title,
    )
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    _mirror_if_enabled(document, conversation)
    return {"status": "ok", "conversation": conversation}

@router.delete("/documents/{document_id}/conversations/{conversation_id}")
def delete_document_conversation(document_id: str, conversation_id: str) -> dict:
    _document_or_404(document_id)
    deleted = conversation_store.delete_conversation(document_id, conversation_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"status": "ok", "deleted": conversation_id}

@router.get("/documents/{document_id}/conversations/{conversation_id}/messages")
def get_conversation_messages(document_id: str, conversation_id: str) -> dict:
    _document_or_404(document_id)
    conversation = conversation_store.get_conversation(document_id, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {
        "document_id": document_id,
        "conversation": conversation,
        "messages": conversation.get("messages", []),
    }

@router.get("/documents/{document_id}/conversations/{conversation_id}/summary")
def get_conversation_summary(document_id: str, conversation_id: str) -> dict:
    _document_or_404(document_id)
    conversation = conversation_store.get_conversation(document_id, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {
        "document_id": document_id,
        "conversation_id": conversation_id,
        "summary": conversation.get("summary") or "",
        "summary_updated_at": conversation.get("summary_updated_at"),
        "last_summarized_message_id": conversation.get("last_summarized_message_id"),
        "message_count": len(conversation.get("messages") or []),
        "memory_items": conversation.get("memory_items") or [],
    }

@router.post("/documents/{document_id}/conversations/{conversation_id}/summary")
async def refresh_conversation_summary(
    document_id: str,
    conversation_id: str,
    payload: ConversationSummaryPatchRequest = Body(default=ConversationSummaryPatchRequest()),
) -> dict:
    document = _document_or_404(document_id)
    conversation = conversation_store.get_conversation(document_id, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    conversation = await memory.summarize_conversation(conversation, force=payload.force)
    _mirror_if_enabled(document, conversation)
    return {
        "status": "ok",
        "document_id": document_id,
        "conversation_id": conversation_id,
        "conversation": conversation,
        "summary": conversation.get("summary") or "",
        "summary_updated_at": conversation.get("summary_updated_at"),
        "memory_items": conversation.get("memory_items") or [],
    }

@router.get("/documents/{document_id}/workspace-memory")
def get_document_workspace_memory(document_id: str) -> dict:
    _document_or_404(document_id)
    from engine.storage import workspace_memory
    return workspace_memory.get_workspace_memory(document_id)

@router.post("/documents/{document_id}/workspace-memory/refresh")
def refresh_document_workspace_memory(document_id: str) -> dict:
    document = _document_or_404(document_id)
    workspace = memory.build_workspace_memory(document_id)
    try:
        obsidian_workspace.mirror_workspace_memory(document, workspace)
    except Exception:  # noqa: BLE001
        logger.exception("Failed to mirror workspace memory")
    return {"status": "ok", "memory": workspace}

@router.post("/documents/{document_id}/ask")
async def ask_assistant(document_id: str, payload: AskRequest) -> dict:
    """Ask the assistant a question about the document."""
    mode = sanitize_mode(payload.mode)
    if not payload.question:
        raise HTTPException(status_code=400, detail="A message is required.")

    status = get_assistant_status()
    if not status["configured"]:
        raise HTTPException(status_code=400, detail=status["reason"])

    entry = _document_or_404(document_id)
    conversation = conversation_store.get_or_create_conversation(
        document_id,
        payload.conversation_id,
    )

    document_title = entry.get("original_filename", "Document")
    profile_id, profile_content, _profile_path = learning_profiles.load_profile(
        learning_profiles.get_document_profile_id(document_id)
    )

    try:
        document_context = build_document_context(
            document_id=document_id,
            question=payload.question,
            active_segment_id=payload.active_segment_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    context_text = document_context.context_text
    included_ids = document_context.included_ids
    retrieved_ids = document_context.retrieved_ids

    if not context_text:
        raise HTTPException(status_code=400, detail="No valid context found for this document.")

    context_text = (
        f"Document context strategy: {document_context.strategy}\n"
        f"Reason: {document_context.reason}\n"
        f"{context_text}"
    )

    # Keep the router informed about the document id and selected segment, but
    # give the prompt builder the coverage-aware context instead of only the
    # active section.
    personal_context_content, _personal_context_path = personal_context.load_personal_context()
    context_bundle = build_context_bundle(
        message=payload.question,
        document_id=document_id,
        conversation_id=conversation["id"],
        active_segment_id=payload.active_segment_id,
        personal_context=personal_context_content,
        learning_profile_content=profile_content,
        document_context=context_text,
        conversation_summary=conversation.get("summary") or "",
        recent_messages=conversation.get("messages", [])[-memory.RECENT_MESSAGE_LIMIT:],
    )
    context_bundle["document_context_strategy"] = document_context.strategy
    context_bundle["document_coverage"] = document_context.coverage
    context_bundle["document_map"] = document_context.document_map

    selected_context_dict = payload.selected_context.model_dump() if payload.selected_context else None

    mode, system_prompt, user_prompt = build_assistant_prompts(
        mode=mode,
        document_title=document_title,
        context_text=context_text,
        question=payload.question,
        conversation_history=context_bundle["recent_messages"],
        conversation_summary=context_bundle["conversation_summary"],
        weak_points=context_bundle["weak_points"],
        drill_items=context_bundle["drill_items"],
        learning_profile_id=profile_id,
        learning_profile_content=context_bundle["learning_profile_content"],
        personal_context_content=context_bundle["personal_context"],
        tasks=context_bundle["tasks"],
        obsidian_search_results=context_bundle["obsidian_search_results"],
        obsidian_search_error=context_bundle["obsidian_search_error"],
        briefing_context=context_bundle["briefing_context"],
        activity_context=context_bundle["activity_context"],
        apple_calendar_events=context_bundle["apple_calendar_events"],
        apple_reminders=context_bundle["apple_reminders"],
        route_intents=context_bundle["intents"],
        selected_context=selected_context_dict,
    )
    context_trace = _safe_context_trace(
        context_bundle,
        included_ids=included_ids,
        profile_id=profile_id,
        document_context_result=document_context,
    )
    conversation.setdefault("metadata", {})
    conversation["metadata"]["learning_profile"] = profile_id
    conversation_store.save_conversation(conversation)

    user_msg_metadata: dict = {"learning_profile": profile_id}
    if selected_context_dict:
        user_msg_metadata["selected_context"] = selected_context_dict

    user_message = conversation_store.append_message(
        document_id,
        conversation["id"],
        role="user",
        content=payload.question,
        mode=mode,
        active_segment_id=payload.active_segment_id,
        context_segment_ids=included_ids,
        provider=status["provider"],
        model=status["model"],
        metadata=user_msg_metadata,
    )

    try:
        answer = await generate_chat_response(system_prompt, user_prompt)
    except AssistantConfigurationError as exc:
        raise _assistant_http_error(exc, 400) from exc
    except AssistantGenerationError as exc:
        logger.exception("Assistant generation failed for document %s", document_id)
        raise _assistant_http_error(exc, 503) from exc

    assistant_message = conversation_store.append_message(
        document_id,
        conversation["id"],
        role="assistant",
        content=answer,
        mode=mode,
        active_segment_id=payload.active_segment_id,
        context_segment_ids=included_ids,
        provider=status["provider"],
        model=status["model"],
        metadata={"learning_profile": profile_id, "context_trace": context_trace},
    )
    conversation = conversation_store.get_conversation(document_id, conversation["id"])
    try:
        conversation = await memory.summarize_conversation(conversation, force=False)
    except Exception:  # noqa: BLE001
        logger.exception("Failed to update conversation memory")
    _mirror_if_enabled(entry, conversation)
    proposed_actions = []
    proposed = None
    if context_bundle["proposed_action_types"]:
        proposed = _propose_local_action_from_message(
            text=payload.question,
            document_id=document_id,
            conversation_id=conversation["id"],
            user_message_id=user_message["id"],
        )
    if proposed:
        proposed_actions.append(proposed)

    return {
        "status": "ok",
        "answer": answer,
        "mode": mode,
        "document_id": document_id,
        "conversation_id": conversation["id"],
        "conversation": conversation,
        "messages": conversation.get("messages", []),
        "user_message": user_message,
        "assistant_message": assistant_message,
        "summary": conversation.get("summary") or "",
        "summary_updated_at": conversation.get("summary_updated_at"),
        "learning_profile": profile_id,
        "active_segment_id": payload.active_segment_id,
        "context_segment_ids": included_ids,
        "retrieval_used": len(retrieved_ids) > 0,
        "retrieved_segment_ids": retrieved_ids,
        "proposed_actions": proposed_actions,
        "router_intents": context_bundle["intents"],
        "context_trace": context_trace,
        "provider": status["provider"],
        "model": status["model"]
    }

@router.post("/documents/{document_id}/conversations/{conversation_id}/messages")
async def post_conversation_message(
    document_id: str,
    conversation_id: str,
    payload: AskRequest,
) -> dict:
    """Append a user message, generate Zayn's response, and return canonical messages."""
    payload.conversation_id = conversation_id
    return await ask_assistant(document_id, payload)
