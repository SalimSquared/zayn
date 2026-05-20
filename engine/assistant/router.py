"""Lightweight intent and context routing for Zayn Assistant Core."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from engine.assistant.briefing import build_today_briefing
from engine.assistant.obsidian_search import search_vault
from engine.integrations.apple import calendar as apple_calendar
from engine.integrations.apple import reminders as apple_reminders
from engine.storage import activity_store, learning_trace_store, task_store


@dataclass
class AssistantRoute:
    intents: list[str] = field(default_factory=list)
    include_document_context: bool = True
    include_tasks: bool = False
    include_weak_points: bool = False
    include_briefing: bool = False
    include_activity: bool = False
    include_apple_calendar: bool = False
    include_apple_reminders: bool = False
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
        route.include_apple_calendar = True
        route.include_apple_reminders = True

    if _has_any(lowered, ("what did you do", "what have we worked on", "what did you save", "activity history", "recent activity", "what happened today")):
        route.intents.append("activity_history")
        route.include_activity = True

    if _has_any(lowered, ("calendar", "schedule this", "put this on my calendar", "study block")):
        route.intents.append("calendar")
        route.include_apple_calendar = True
        if _has_any(lowered, ("schedule", "put this on my calendar", "create event", "study block")):
            route.proposed_action_types.append("create_calendar_event")

    if _has_any(lowered, ("apple reminder", "apple reminders", "add this to reminders", "create a reminder", "reminders")):
        route.intents.append("apple_reminders")
        route.include_apple_reminders = True
        if _has_any(lowered, ("remind me", "add this to reminders", "create a reminder")):
            route.proposed_action_types.append("create_apple_reminder")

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


def _apple_context() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    from datetime import date, datetime, time, timedelta
    today = date.today()
    events: list[dict[str, Any]] = []
    reminders: list[dict[str, Any]] = []
    try:
        events = apple_calendar.list_events(
            start=datetime.combine(today, time.min).isoformat(),
            end=datetime.combine(today + timedelta(days=1), time.min).isoformat(),
        )[:8]
    except Exception:  # noqa: BLE001
        events = []
    try:
        reminders = apple_reminders.list_reminders(open_only=True)[:8]
    except Exception:  # noqa: BLE001
        reminders = []
    return events, reminders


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

    activity_context: list[dict[str, Any]] = []
    if route.include_activity:
        activity_context = activity_store.list_activity(limit=12)

    apple_events: list[dict[str, Any]] = []
    apple_reminder_items: list[dict[str, Any]] = []
    if route.include_apple_calendar or route.include_apple_reminders:
        apple_events, apple_reminder_items = _apple_context()
        if not route.include_apple_calendar:
            apple_events = []
        if not route.include_apple_reminders:
            apple_reminder_items = []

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
        "activity_context": activity_context,
        "apple_calendar_events": apple_events,
        "apple_reminders": apple_reminder_items,
        "proposed_action_types": route.proposed_action_types,
    }
