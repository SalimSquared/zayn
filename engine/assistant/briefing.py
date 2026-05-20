"""Morning briefing aggregation for Zayn's local assistant layer."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from typing import Any

from engine.storage import (
    artifact_store,
    conversation_store,
    document_store,
    learning_trace_store,
    task_store,
    workspace_memory,
)
from engine.integrations.apple import calendar as apple_calendar
from engine.integrations.apple import reminders as apple_reminders_module
from engine.settings.local_settings import get_settings


def _parse_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).date()
    except ValueError:
        try:
            return date.fromisoformat(value)
        except ValueError:
            return None


def _item(text: str, metadata: dict[str, Any] | None = None) -> dict[str, Any]:
    return {"text": text, "metadata": metadata or {}}


def _recent_documents(limit: int = 5) -> list[dict[str, Any]]:
    try:
        docs = document_store.list_manifest_entries()
    except Exception:  # noqa: BLE001
        return []
    return sorted(docs, key=lambda item: item.get("created_at", ""), reverse=True)[:limit]


def _recent_conversations(documents: list[dict[str, Any]], limit: int = 6) -> list[dict[str, Any]]:
    conversations: list[dict[str, Any]] = []
    for doc in documents:
        doc_id = doc.get("document_id")
        if not doc_id:
            continue
        try:
            for conv in conversation_store.list_conversations(doc_id, ensure_default=False):
                conv = dict(conv)
                conv["document_title"] = doc.get("original_filename") or doc_id
                conversations.append(conv)
        except Exception:  # noqa: BLE001
            continue
    return sorted(conversations, key=lambda item: item.get("updated_at", ""), reverse=True)[:limit]


def _recent_artifacts(documents: list[dict[str, Any]], limit: int = 6) -> list[dict[str, Any]]:
    artifacts: list[dict[str, Any]] = []
    for doc in documents:
        doc_id = doc.get("document_id")
        if not doc_id:
            continue
        try:
            for artifact in artifact_store.list_artifacts(doc_id):
                artifact = dict(artifact)
                artifact["document_title"] = doc.get("original_filename") or doc_id
                artifacts.append(artifact)
        except Exception:  # noqa: BLE001
            continue
    return sorted(artifacts, key=lambda item: item.get("updated_at", ""), reverse=True)[:limit]


def build_today_briefing() -> dict[str, Any]:
    today = date.today()
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    documents = _recent_documents(limit=8)
    conversations = _recent_conversations(documents)
    artifacts = _recent_artifacts(documents)
    tasks = task_store.list_tasks(open_only=True)
    apple_settings = get_settings().get("apple_integrations", {})
    calendar_events: list[dict[str, Any]] = []
    apple_reminder_items: list[dict[str, Any]] = []
    if apple_settings.get("include_calendar_in_briefing", True):
        try:
            start = datetime.combine(today, time.min).isoformat()
            end = datetime.combine(today + timedelta(days=1), time.min).isoformat()
            calendar_events = apple_calendar.list_events(start=start, end=end)[:8]
        except Exception:  # noqa: BLE001
            calendar_events = []
    if apple_settings.get("include_reminders_in_briefing", True):
        try:
            apple_reminder_items = apple_reminders_module.list_reminders(open_only=True, due_today=False)[:8]
        except Exception:  # noqa: BLE001
            apple_reminder_items = []
    high_priority = [task for task in tasks if task.get("priority") == "high"]
    due_today = []
    overdue = []
    for task in tasks:
        due = _parse_date(task.get("due_date"))
        if not due:
            continue
        if due < today:
            overdue.append(task)
        elif due == today:
            due_today.append(task)

    weak_points: list[dict[str, Any]] = []
    queued_drills: list[dict[str, Any]] = []
    memories: list[dict[str, Any]] = []
    for doc in documents:
        doc_id = doc.get("document_id")
        if not doc_id:
            continue
        try:
            weak_points.extend(learning_trace_store.open_weak_points(doc_id, limit=3))
            queued_drills.extend(learning_trace_store.queued_drills(doc_id, limit=3))
            memory = workspace_memory.get_workspace_memory(doc_id)
            if memory.get("summary"):
                memories.append({
                    "document_id": doc_id,
                    "document_title": doc.get("original_filename") or doc_id,
                    "summary": memory.get("summary"),
                    "updated_at": memory.get("updated_at"),
                })
        except Exception:  # noqa: BLE001
            continue

    focus_items = []
    if overdue:
        focus_items.append(_item(f"{len(overdue)} overdue task{'s' if len(overdue) != 1 else ''} need attention."))
    if due_today:
        focus_items.append(_item(f"{len(due_today)} task{'s' if len(due_today) != 1 else ''} due today."))
    if high_priority:
        focus_items.append(_item(f"{len(high_priority)} high-priority open task{'s' if len(high_priority) != 1 else ''}."))
    if not focus_items:
        focus_items.append(_item("No urgent local tasks are due today. Choose one small move to restart momentum."))

    sections = [
        {
            "title": "Today's Focus",
            "items": focus_items,
        },
        {
            "title": "Open Tasks",
            "items": [
                _item(task.get("title") or "Untitled task", {"id": task.get("id"), "priority": task.get("priority")})
                for task in tasks[:8]
            ] or [_item("No open tasks yet.")],
        },
        {
            "title": "Calendar Today",
            "items": [
                _item(
                    f"{event.get('title') or 'Untitled event'} — {event.get('start')}",
                    {"id": event.get("id"), "calendar_name": event.get("calendar_name")},
                )
                for event in calendar_events[:6]
            ] or [_item("No Apple Calendar events found for today.")],
        },
        {
            "title": "Apple Reminders",
            "items": [
                _item(
                    reminder.get("title") or "Untitled reminder",
                    {"id": reminder.get("id"), "list_name": reminder.get("list_name"), "due_date": reminder.get("due_date")},
                )
                for reminder in apple_reminder_items[:6]
            ] or [_item("No open Apple Reminders found.")],
        },
        {
            "title": "Documents To Continue",
            "items": [
                _item(doc.get("original_filename") or doc.get("document_id"), {"document_id": doc.get("document_id")})
                for doc in documents[:5]
            ] or [_item("No documents imported yet.")],
        },
        {
            "title": "Recent Conversations",
            "items": [
                _item(
                    f"{conv.get('title') or 'New chat'} — {conv.get('document_title')}",
                    {"conversation_id": conv.get("id"), "document_id": conv.get("document_id")},
                )
                for conv in conversations[:5]
            ] or [_item("No recent conversations yet.")],
        },
        {
            "title": "Weak Points To Review",
            "items": [
                _item(item.get("title") or "Untitled weak point", {"id": item.get("id")})
                for item in weak_points[:6]
            ] or [_item("No open weak points recorded.")],
        },
        {
            "title": "Open Loops",
            "items": [
                _item(f"{len(queued_drills)} queued drill{'s' if len(queued_drills) != 1 else ''}."),
                _item(f"{len(artifacts)} recent artifact{'s' if len(artifacts) != 1 else ''} available for review."),
                _item(f"{len(memories)} document workspace memor{'ies' if len(memories) != 1 else 'y'} available."),
            ],
        },
    ]

    markdown_lines = [f"# Morning Briefing - {today.isoformat()}", "", "Good morning, Salim.", "", "Here is what Zayn sees:", ""]
    for idx, section in enumerate(sections, start=1):
        markdown_lines.extend([f"## {idx}. {section['title']}", ""])
        for item in section["items"]:
            markdown_lines.append(f"- {item['text']}")
        markdown_lines.append("")
    markdown_lines.extend(["## Recommended Next Action", "", "Start with the smallest concrete move.", ""])
    markdown = "\n".join(markdown_lines).rstrip() + "\n"

    spoken_parts = [
        "Good morning, Salim.",
        "Here is what Zayn sees.",
        focus_items[0]["text"],
    ]
    if tasks:
        spoken_parts.append(f"You have {len(tasks)} open local task{'s' if len(tasks) != 1 else ''}.")
        spoken_parts.append(f"Start with: {tasks[0].get('title')}.")
    if calendar_events:
        spoken_parts.append(f"You have {len(calendar_events)} calendar event{'s' if len(calendar_events) != 1 else ''} today.")
    if apple_reminder_items:
        spoken_parts.append(f"You have {len(apple_reminder_items)} open Apple Reminder{'s' if len(apple_reminder_items) != 1 else ''}.")
    if weak_points:
        spoken_parts.append(f"One weak point worth reviewing is: {weak_points[0].get('title')}.")
    spoken_parts.append("Start with the smallest concrete move.")

    return {
        "date": today.isoformat(),
        "created_at": now,
        "status": "ok",
        "sections": sections,
        "markdown": markdown,
        "spoken_text": " ".join(spoken_parts),
        "source_counts": {
            "open_tasks": len(tasks),
            "apple_calendar_events": len(calendar_events),
            "apple_reminders": len(apple_reminder_items),
            "high_priority_tasks": len(high_priority),
            "due_today": len(due_today),
            "overdue": len(overdue),
            "recent_documents": len(documents),
            "recent_conversations": len(conversations),
            "recent_artifacts": len(artifacts),
            "open_weak_points": len(weak_points),
            "queued_drills": len(queued_drills),
        },
    }
