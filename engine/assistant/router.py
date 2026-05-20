"""Lightweight intent and context routing for Zayn Assistant Core."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from engine.assistant.briefing import build_today_briefing
from engine.assistant.obsidian_search import search_vault
from engine.storage import learning_trace_store, task_store


@dataclass
class AssistantRoute:
    intents: list[str] = field(default_factory=list)
    include_document_context: bool = True
    include_tasks: bool = False
    include_weak_points: bool = False
    include_briefing: bool = False
    search_obsidian: bool = False
    strong_personal_context: bool = False
    proposed_action_types: list[str] = field(default_factory=list)
    obsidian_query: str = ""


def _has_any(text: str, markers: tuple[str, ...]) -> bool:
    return any(marker in text for marker in markers)


def route_message(
    *,
    message: str,
    document_id: str | None = None,
    conversation_id: str | None = None,
    active_segment_id: str | None = None,
) -> AssistantRoute:
    del conversation_id
    lowered = message.lower()
    route = AssistantRoute(include_document_context=bool(document_id))

    if active_segment_id or _has_any(lowered, ("this section", "selected passage", "this passage", "this document")):
        route.intents.append("document_context")
        route.include_document_context = bool(document_id)

    if _has_any(lowered, ("today", "focus", "plan", "what should i do", "open loops", "priorit", "next step")):
        route.intents.append("planning")
        route.include_tasks = True
        route.include_briefing = True

    if _has_any(lowered, ("search my notes", "check my obsidian", "what have i written", "do i have anything", "search obsidian")):
        route.intents.append("obsidian_search")
        route.search_obsidian = True
        route.obsidian_query = message

    if _has_any(lowered, ("remind me", "i should", "i need to", "make this a task", "follow up", "follow-up", "save this as something to do")):
        route.intents.append("actionable")
        route.include_tasks = True
        route.proposed_action_types.append("create_follow_up" if "follow" in lowered or "remind me" in lowered else "create_task")

    if _has_any(lowered, ("quiz me", "drill", "weak point", "weak points", "miss list", "test me")):
        route.intents.append("study_recall")
        route.include_weak_points = True

    if _has_any(lowered, ("make notes", "save this", "artifact", "study guide", "flashcards", "claim map")):
        route.intents.append("artifact_output")

    if _has_any(lowered, ("who am i", "how do i work", "given how i work", "help me decide", "my goals", "what matters to me")):
        route.intents.append("personal_context")
        route.strong_personal_context = True
        route.include_tasks = True

    if not route.intents:
        route.intents.append("ask")
    return route


def _tasks_context(document_id: str | None, limit: int = 8) -> list[dict[str, Any]]:
    tasks = task_store.list_tasks(open_only=True, document_id=document_id) if document_id else []
    if len(tasks) < limit:
        seen = {task.get("id") for task in tasks}
        for task in task_store.list_tasks(open_only=True):
            if task.get("id") not in seen:
                tasks.append(task)
            if len(tasks) >= limit:
                break
    return tasks[:limit]


def build_context_bundle(
    *,
    message: str,
    document_id: str | None = None,
    conversation_id: str | None = None,
    active_segment_id: str | None = None,
    personal_context: str = "",
    learning_profile_content: str = "",
    document_context: str = "",
    conversation_summary: str = "",
    recent_messages: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    route = route_message(
        message=message,
        document_id=document_id,
        conversation_id=conversation_id,
        active_segment_id=active_segment_id,
    )
    obsidian_results: list[dict[str, Any]] = []
    obsidian_error = ""
    if route.search_obsidian:
        result = search_vault(route.obsidian_query or message, limit=5)
        if result.get("status") == "ok":
            obsidian_results = result.get("results", [])[:5]
        else:
            obsidian_error = result.get("message", "Obsidian search failed.")

    briefing_context = None
    if route.include_briefing:
        try:
            briefing_context = build_today_briefing()
        except Exception:  # noqa: BLE001
            briefing_context = None

    weak_points: list[dict[str, Any]] = []
    drill_items: list[dict[str, Any]] = []
    if route.include_weak_points and document_id:
        weak_points = learning_trace_store.open_weak_points(document_id, limit=8)
        drill_items = learning_trace_store.queued_drills(document_id, limit=5)

    return {
        "route": route,
        "intents": route.intents,
        "personal_context": personal_context[:12000],
        "learning_profile_content": learning_profile_content[:12000],
        "document_context": document_context,
        "conversation_summary": conversation_summary,
        "recent_messages": (recent_messages or [])[-10:],
        "tasks": _tasks_context(document_id if route.include_tasks else None) if route.include_tasks else [],
        "weak_points": weak_points,
        "drill_items": drill_items,
        "obsidian_search_results": obsidian_results,
        "obsidian_search_error": obsidian_error,
        "briefing_context": briefing_context,
        "proposed_action_types": route.proposed_action_types,
    }
