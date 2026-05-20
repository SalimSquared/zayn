"""Mirror Zayn document workspaces into an Obsidian vault."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from engine.settings.local_settings import get_settings
from engine.storage import artifact_store


def safe_filename(value: str, fallback: str = "Untitled") -> str:
    safe = re.sub(r'[<>:"/\\|?*\x00-\x1f]', " ", value)
    safe = re.sub(r"\s+", " ", safe).strip().strip(".")
    return (safe or fallback)[:90]


def obsidian_enabled() -> bool:
    exports = get_settings().get("exports", {})
    return bool(exports.get("write_to_obsidian") and exports.get("obsidian_vault_path"))


def workspace_root() -> Path | None:
    exports = get_settings().get("exports", {})
    vault = exports.get("obsidian_vault_path")
    if not exports.get("write_to_obsidian") or not vault:
        return None
    return Path(vault).expanduser() / "Documents"


def document_workspace_dir(document: dict[str, Any]) -> Path | None:
    root = workspace_root()
    if root is None:
        return None
    title = document.get("original_filename") or document.get("title") or document.get("document_id") or "Document"
    return root / safe_filename(title, "Document")


def ensure_document_workspace(document: dict[str, Any]) -> Path | None:
    base = document_workspace_dir(document)
    if base is None:
        return None
    (base / "Conversations").mkdir(parents=True, exist_ok=True)
    (base / "Notes").mkdir(parents=True, exist_ok=True)
    (base / "Artifacts").mkdir(parents=True, exist_ok=True)
    for folder in ["Notes", "Summaries", "Drill Sets", "Lectures", "Claim Maps", "Other"]:
        (base / "Artifacts" / folder).mkdir(parents=True, exist_ok=True)

    title = document.get("original_filename") or document.get("title") or "Document"
    document_id = document.get("document_id") or document.get("id") or ""
    learning_profile = document.get("learning_profile", "")
    document_md = f"""---
type: zayn-document
document_id: {document_id}
title: "{title}"
---

# {title}

- **Document ID:** `{document_id}`
- **Parser:** {document.get("parser", "")}
- **Pages:** {document.get("page_count", "")}
- **Segments:** {document.get("segment_count", "")}
- **Imported:** {document.get("created_at", "")}

## Workspace

- [[Metadata]]
- [[Highlights]]
- Conversations live in `Conversations/`
- Notes and artifacts live in `Artifacts/`
"""
    metadata_md = f"""---
type: zayn-document-metadata
document_id: {document_id}
---

# Metadata

| Field | Value |
| --- | --- |
| document_id | `{document_id}` |
| title | {title} |
| parser | {document.get("parser", "")} |
| page_count | {document.get("page_count", "")} |
| segment_count | {document.get("segment_count", "")} |
| created_at | {document.get("created_at", "")} |
| updated_at | {document.get("updated_at", "")} |
| learning_profile | {learning_profile} |
| stored_pdf_path | `{document.get("stored_pdf_path", "")}` |
"""
    highlights = base / "Highlights.md"
    (base / "Document.md").write_text(document_md, encoding="utf-8")
    (base / "Metadata.md").write_text(metadata_md, encoding="utf-8")
    if not highlights.exists():
        highlights.write_text("# Highlights\n\n", encoding="utf-8")
    return base


def miss_list_markdown(document: dict[str, Any], trace: dict[str, Any]) -> str:
    document_id = document.get("document_id") or document.get("id") or trace.get("document_id", "")
    lines = [
        "---",
        "type: zayn-miss-list",
        f"document_id: {document_id}",
        f"updated_at: {trace.get('updated_at') or ''}",
        "---",
        "",
        "# Miss List",
        "",
        "## Open Weak Points",
        "",
    ]
    weak_points = trace.get("weak_points") or []
    open_items = [item for item in weak_points if item.get("status") == "open"]
    if open_items:
        for item in open_items:
            lines.extend([
                f"### {item.get('title') or 'Untitled'}",
                f"- Status: {item.get('status', '')}",
                f"- Mastery: {item.get('mastery', '')}",
                f"- Source conversation: {item.get('source_conversation_id') or ''}",
                f"- Tags: {', '.join(item.get('tags') or [])}",
                "",
                item.get("description") or "",
                "",
            ])
    else:
        lines.extend(["No open weak points.", ""])

    lines.extend(["## Drill Queue", ""])
    drills = trace.get("drill_items") or []
    queued = [item for item in drills if item.get("status") in {"queued", "missed"}]
    if queued:
        for item in queued:
            lines.extend([
                f"### {item.get('question') or 'Untitled drill'}",
                f"- Status: {item.get('status', '')}",
                f"- Weak point: {item.get('weak_point_id') or ''}",
                "",
                "Expected answer:",
                "",
                item.get("expected_answer") or "",
                "",
            ])
    else:
        lines.extend(["No queued drills.", ""])
    return "\n".join(lines).rstrip() + "\n"


def mirror_learning_trace(document: dict[str, Any], trace: dict[str, Any]) -> str | None:
    base = ensure_document_workspace(document)
    if base is None:
        return None
    out_path = base / "Miss List.md"
    out_path.write_text(miss_list_markdown(document, trace), encoding="utf-8")
    return str(out_path)


def _task_line(task: dict[str, Any]) -> list[str]:
    checked = "x" if task.get("status") == "completed" else " "
    title = task.get("title") or "Untitled task"
    lines = [
        f"- [{checked}] {title}",
        f"  - Priority: {task.get('priority', 'normal')}",
        f"  - Kind: {task.get('kind', 'task')}",
        f"  - Status: {task.get('status', 'open')}",
        f"  - Created: {task.get('created_at', '')}",
    ]
    if task.get("due_date"):
        lines.append(f"  - Due: {task.get('due_date')}")
    if task.get("reminder_at"):
        lines.append(f"  - Reminder: {task.get('reminder_at')}")
    if task.get("document_id"):
        lines.append(f"  - Document: `{task.get('document_id')}`")
    if task.get("conversation_id"):
        lines.append(f"  - Conversation: `{task.get('conversation_id')}`")
    if task.get("description"):
        lines.extend(["  - Notes:", f"    {task.get('description')}"])
    return lines


def tasks_markdown(tasks: list[dict[str, Any]], *, title: str = "Zayn Tasks") -> str:
    open_tasks = [item for item in tasks if item.get("status") in {"open", "in_progress"}]
    completed = [item for item in tasks if item.get("status") == "completed"]
    updated_at = tasks[0].get("updated_at") if tasks else ""
    lines = [
        "---",
        "type: zayn-tasks",
        f"updated_at: {updated_at}",
        "---",
        "",
        f"# {title}",
        "",
        "## Open",
        "",
    ]
    if open_tasks:
        for task in open_tasks:
            lines.extend(_task_line(task))
    else:
        lines.append("No open tasks.")
    lines.extend(["", "## Completed", ""])
    if completed:
        for task in completed:
            lines.extend(_task_line(task))
    else:
        lines.append("No completed tasks.")
    return "\n".join(lines).rstrip() + "\n"


def mirror_global_tasks(tasks: list[dict[str, Any]]) -> str | None:
    exports = get_settings().get("exports", {})
    vault = exports.get("obsidian_vault_path")
    if not exports.get("write_to_obsidian") or not vault:
        return None
    out_dir = Path(vault).expanduser() / "Zayn System"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "Tasks.md"
    out_path.write_text(tasks_markdown(tasks, title="Zayn Tasks"), encoding="utf-8")
    return str(out_path)


def activity_markdown(events: list[dict[str, Any]]) -> str:
    lines = [
        "---",
        "type: zayn-activity",
        f"updated_at: {events[0].get('created_at') if events else ''}",
        "---",
        "",
        "# Zayn Activity",
        "",
    ]
    if not events:
        lines.append("No activity recorded yet.")
        return "\n".join(lines).rstrip() + "\n"
    current_day = ""
    for event in events:
        day = (event.get("created_at") or "")[:10] or "Undated"
        if day != current_day:
            current_day = day
            lines.extend(["", f"## {day}", ""])
        status = event.get("status") or "info"
        event_type = event.get("type") or "system_event"
        lines.append(f"- **{event.get('title') or 'Zayn activity'}** `{event_type}` `{status}`")
        if event.get("description"):
            lines.append(f"  - {event.get('description')}")
        source = event.get("source") or {}
        if source.get("document_id"):
            lines.append(f"  - Document: `{source.get('document_id')}`")
        if source.get("task_id"):
            lines.append(f"  - Task: `{source.get('task_id')}`")
    return "\n".join(lines).rstrip() + "\n"


def mirror_activity(events: list[dict[str, Any]]) -> str | None:
    exports = get_settings().get("exports", {})
    vault = exports.get("obsidian_vault_path")
    if not exports.get("write_to_obsidian") or not vault:
        return None
    out_dir = Path(vault).expanduser() / "Zayn System"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "Activity.md"
    out_path.write_text(activity_markdown(events), encoding="utf-8")
    return str(out_path)


def mirror_briefing(briefing: dict[str, Any]) -> str | None:
    exports = get_settings().get("exports", {})
    vault = exports.get("obsidian_vault_path")
    if not exports.get("write_to_obsidian") or not vault:
        return None
    date = briefing.get("date") or "today"
    out_dir = Path(vault).expanduser() / "Zayn System" / "Briefings"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"{date} Morning Briefing.md"
    markdown = briefing.get("markdown") or ""
    content = "\n".join([
        "---",
        "type: zayn-briefing",
        f"date: {date}",
        f"created_at: {briefing.get('created_at') or ''}",
        "---",
        "",
        markdown,
    ]).rstrip() + "\n"
    out_path.write_text(content, encoding="utf-8")
    return str(out_path)


def mirror_document_tasks(document: dict[str, Any], tasks: list[dict[str, Any]]) -> str | None:
    base = ensure_document_workspace(document)
    if base is None:
        return None
    document_id = document.get("document_id") or document.get("id")
    filtered = [task for task in tasks if task.get("document_id") == document_id]
    out_path = base / "Tasks.md"
    out_path.write_text(tasks_markdown(filtered, title="Document Tasks"), encoding="utf-8")
    return str(out_path)


def conversation_filename(conversation: dict[str, Any]) -> str:
    title = safe_filename(conversation.get("title") or "New chat", "New chat")
    return f"{conversation['id']} - {title}.md"


def conversation_markdown(conversation: dict[str, Any], document: dict[str, Any]) -> str:
    title = conversation.get("title") or "New chat"
    lines = [
        "---",
        "type: zayn-conversation",
        f"document_id: {conversation['document_id']}",
        f"conversation_id: {conversation['id']}",
        f"learning_profile: {conversation.get('metadata', {}).get('learning_profile', '')}",
        f'title: "{title}"',
        f"created_at: {conversation.get('created_at', '')}",
        f"updated_at: {conversation.get('updated_at', '')}",
        "---",
        "",
        f"# {title}",
        "",
        f"Document: {document.get('original_filename') or document.get('title') or conversation['document_id']}",
        "",
    ]
    if conversation.get("summary"):
        lines.extend([
            "## Thread Summary",
            "",
            conversation.get("summary", ""),
            "",
        ])
    lines.extend(["## Conversation", ""])
    for message in conversation.get("messages", []):
        speaker = "Zayn" if message.get("role") == "assistant" else message.get("role", "user").title()
        lines.extend([
            f"## {speaker} - {message.get('created_at', '')}",
            "",
            message.get("content", ""),
            "",
        ])
        ctx = message.get("context_segment_ids") or []
        if ctx:
            lines.extend([f"_Context segments: {', '.join(ctx)}_", ""])
    return "\n".join(lines).rstrip() + "\n"


def mirror_conversation(document: dict[str, Any], conversation: dict[str, Any]) -> str | None:
    base = ensure_document_workspace(document)
    if base is None:
        return None
    conv_dir = base / "Conversations"
    current_name = conversation_filename(conversation)

    # Remove stale title variants for this stable conversation id.
    for old in conv_dir.glob(f"{conversation['id']} - *.md"):
        if old.name != current_name:
            old.unlink()

    out_path = conv_dir / current_name
    out_path.write_text(conversation_markdown(conversation, document), encoding="utf-8")
    return str(out_path)


def artifact_folder_name(artifact_type: str) -> str:
    return {
        "note": "Notes",
        "summary": "Summaries",
        "drill_set": "Drill Sets",
        "flashcards": "Drill Sets",
        "driving_lecture": "Lectures",
        "claim_map": "Claim Maps",
        "concept_map": "Claim Maps",
        "miss_list": "Drill Sets",
        "study_guide": "Summaries",
    }.get(artifact_type, "Other")


def artifact_filename(artifact: dict[str, Any]) -> str:
    title = safe_filename(artifact.get("title") or "Untitled", "Untitled")
    return f"{artifact['id']} - {title}.md"


def mirror_artifact(document: dict[str, Any], artifact: dict[str, Any]) -> str | None:
    base = ensure_document_workspace(document)
    if base is None:
        return None
    artifact_type = artifact.get("type") or artifact.get("artifact_type") or "other"
    out_dir = base / "Artifacts" / artifact_folder_name(artifact_type)
    out_dir.mkdir(parents=True, exist_ok=True)
    current_name = artifact_filename(artifact)

    for old in out_dir.glob(f"{artifact['id']} - *.md"):
        if old.name != current_name:
            old.unlink()

    out_path = out_dir / current_name
    out_path.write_text(artifact_store.artifact_markdown(artifact), encoding="utf-8")
    return str(out_path)


def workspace_memory_markdown(document: dict[str, Any], memory: dict[str, Any]) -> str:
    document_id = document.get("document_id") or document.get("id") or memory.get("document_id", "")
    lines = [
        "---",
        "type: zayn-workspace-memory",
        f"document_id: {document_id}",
        f"updated_at: {memory.get('updated_at') or ''}",
        "---",
        "",
        "# Workspace Memory",
        "",
        memory.get("summary") or "No workspace memory yet.",
        "",
    ]
    items = memory.get("memory_items") or []
    if items:
        lines.extend(["## Memory Items", ""])
        for item in items:
            lines.append(f"- **{item.get('type', 'item')}**: {item.get('text', '')}")
    return "\n".join(lines).rstrip() + "\n"


def mirror_workspace_memory(document: dict[str, Any], memory: dict[str, Any]) -> str | None:
    base = ensure_document_workspace(document)
    if base is None:
        return None
    out_path = base / "Workspace Memory.md"
    out_path.write_text(workspace_memory_markdown(document, memory), encoding="utf-8")
    return str(out_path)
