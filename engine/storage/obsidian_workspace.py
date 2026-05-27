"""Mirror Zayn document workspaces into an Obsidian vault."""

from __future__ import annotations

import re
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from engine.paths import DATA_DIR
from engine.settings.local_settings import get_settings
from engine.storage import artifact_store


def safe_filename(value: str, fallback: str = "Untitled") -> str:
    safe = re.sub(r'[<>:"/\\|?*\x00-\x1f]', " ", value)
    safe = re.sub(r"\s+", " ", safe).strip().strip(".")
    return (safe or fallback)[:90]


def obsidian_enabled() -> bool:
    exports = get_settings().get("exports", {})
    return bool(exports.get("write_to_obsidian") and exports.get("obsidian_vault_path"))


def _mirror_flag(name: str) -> bool:
    exports = get_settings().get("exports", {})
    return bool(exports.get(name) or exports.get("mirror_internal_to_obsidian"))


def workspace_root() -> Path | None:
    exports = get_settings().get("exports", {})
    vault = exports.get("obsidian_vault_path")
    if not exports.get("write_to_obsidian") or not vault:
        return None
    return Path(vault).expanduser() / "Documents"


def document_workspace_dir(document: dict[str, Any]) -> Path | None:
    exports = get_settings().get("exports", {})
    vault = exports.get("obsidian_vault_path")
    if not exports.get("write_to_obsidian") or not vault:
        return None
    title = document.get("original_filename") or document.get("title") or document.get("document_id") or "Document"
    return Path(vault).expanduser() / "01 Sources" / safe_filename(title, "Document")


def source_note_path(document: dict[str, Any]) -> Path | None:
    exports = get_settings().get("exports", {})
    vault = exports.get("obsidian_vault_path")
    if not exports.get("write_to_obsidian") or not vault:
        return None
    title = document.get("original_filename") or document.get("title") or document.get("document_id") or "Document"
    return Path(vault).expanduser() / "01 Sources" / f"{safe_filename(title, 'Document')}.md"


def delete_document_workspace(document: dict[str, Any]) -> bool:
    """Remove the Obsidian workspace folder and source note for a document.

    Returns True if anything was found and deleted, False otherwise.
    Errors are logged, not raised.
    """
    import logging
    logger = logging.getLogger("zayn.obsidian_workspace")
    deleted = False

    # Delete companion folder (01 Sources/{title}/)
    workspace = document_workspace_dir(document)
    if workspace is not None and workspace.exists():
        try:
            shutil.rmtree(workspace)
            logger.info("Deleted Obsidian companion folder: %s", workspace)
            deleted = True
        except Exception:
            logger.exception("Failed to delete Obsidian companion folder: %s", workspace)

    # Delete source note (01 Sources/{title}.md)
    note = source_note_path(document)
    if note is not None and note.exists():
        try:
            note.unlink()
            logger.info("Deleted Obsidian source note: %s", note)
            deleted = True
        except Exception:
            logger.exception("Failed to delete Obsidian source note: %s", note)

    # Also clean up old Documents/{title}/ structure for backward compat
    exports = get_settings().get("exports", {})
    vault_str = exports.get("obsidian_vault_path")
    if vault_str and exports.get("write_to_obsidian"):
        title = document.get("original_filename") or document.get("title") or document.get("document_id") or "Document"
        old_dir = Path(vault_str).expanduser() / "Documents" / safe_filename(title, "Document")
        if old_dir.exists():
            try:
                shutil.rmtree(old_dir)
                logger.info("Deleted old Obsidian workspace: %s", old_dir)
                deleted = True
            except Exception:
                pass
    return deleted


def ensure_document_workspace(document: dict[str, Any]) -> Path | None:
    companion_dir = document_workspace_dir(document)
    if companion_dir is None:
        return None

    title = document.get("original_filename") or document.get("title") or "Document"
    document_id = document.get("document_id") or document.get("id") or ""
    page_count = document.get("page_count") or ""
    parser = document.get("parser") or "pdf"

    # Create companion folder and subfolders
    for subfolder in ("Notes", "Glossaries", "Conversations", "PDF"):
        (companion_dir / subfolder).mkdir(parents=True, exist_ok=True)

    # Create source note at 01 Sources/{title}.md (sibling of companion folder)
    note = companion_dir.parent / f"{companion_dir.name}.md"
    if not note.exists():
        source_md = "\n".join([
            "---",
            "type: source",
            "source_type: pdf",
            "status: reading",
            "created_by: Zayn",
            f"zayn_document_id: {document_id}",
            f"original_file_name: {title}",
            *(([f"page_count: {page_count}"]) if page_count else []),
            "tags:",
            "  - source/pdf",
            "  - zayn/source",
            "---",
            "",
            f"# {title}",
            "",
            "## Summary",
            "",
            "<!-- ZAYN:SUMMARY_START -->",
            "<!-- ZAYN:SUMMARY_END -->",
            "",
            "## Reading Map",
            "",
            f"- [[Reading Map - {safe_filename(title, 'Document')}]]",
            "",
            "## Key Concepts",
            "",
            "<!-- ZAYN:KEY_CONCEPTS_START -->",
            "<!-- ZAYN:KEY_CONCEPTS_END -->",
            "",
            "## Notes Created From This Source",
            "",
            "<!-- ZAYN:NOTES_CREATED_START -->",
            "<!-- ZAYN:NOTES_CREATED_END -->",
            "",
            "## Glossaries",
            "",
            "<!-- ZAYN:GLOSSARIES_START -->",
            "<!-- ZAYN:GLOSSARIES_END -->",
            "",
            "## Conversations",
            "",
            "<!-- ZAYN:CONVERSATIONS_START -->",
            "<!-- ZAYN:CONVERSATIONS_END -->",
            "",
            "## Questions",
            "",
            "<!-- ZAYN:QUESTIONS_START -->",
            "<!-- ZAYN:QUESTIONS_END -->",
        ])
        note.write_text(source_md, encoding="utf-8")

    # Create Reading Map in companion folder
    reading_map = companion_dir / "Reading Map.md"
    if not reading_map.exists():
        rm_title = f"Reading Map - {safe_filename(title, 'Document')}"
        reading_map_md = "\n".join([
            f"# {rm_title}",
            "",
            f"Source: [[{safe_filename(title, 'Document')}]]",
            "",
            "## Structure",
            "",
            "<!-- ZAYN:STRUCTURE_START -->",
            "<!-- ZAYN:STRUCTURE_END -->",
            "",
            "## Key Concepts",
            "",
            "<!-- ZAYN:KEY_CONCEPTS_START -->",
            "<!-- ZAYN:KEY_CONCEPTS_END -->",
            "",
            "## Notes",
            "",
            "<!-- ZAYN:NOTES_START -->",
            "<!-- ZAYN:NOTES_END -->",
            "",
            "## Glossaries",
            "",
            "<!-- ZAYN:GLOSSARIES_START -->",
            "<!-- ZAYN:GLOSSARIES_END -->",
            "",
            "## Questions",
            "",
            "<!-- ZAYN:QUESTIONS_START -->",
            "<!-- ZAYN:QUESTIONS_END -->",
        ])
        reading_map.write_text(reading_map_md, encoding="utf-8")

    return companion_dir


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
    if not _mirror_flag("mirror_learning_traces"):
        return None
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
    if not _mirror_flag("mirror_tasks"):
        return None
    exports = get_settings().get("exports", {})
    vault = exports.get("obsidian_vault_path")
    if not exports.get("write_to_obsidian") or not vault:
        return None
    out_dir = Path(vault).expanduser() / "Assistant" / "Internal"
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
    if not _mirror_flag("mirror_activity"):
        return None
    exports = get_settings().get("exports", {})
    vault = exports.get("obsidian_vault_path")
    if not exports.get("write_to_obsidian") or not vault:
        return None
    out_dir = Path(vault).expanduser() / "Assistant" / "Internal"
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
    out_dir = Path(vault).expanduser() / "Assistant" / "Briefings"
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
    if not _mirror_flag("mirror_tasks"):
        return None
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
    if not _mirror_flag("mirror_conversations"):
        return None
    base = ensure_document_workspace(document)
    if base is None:
        return None
    conv_dir = base / "Conversations"
    conv_dir.mkdir(parents=True, exist_ok=True)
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
    title = safe_filename(clean_artifact_title(artifact.get("title") or "Untitled"), "Untitled")
    return f"{title}.md"


def clean_artifact_title(title: str) -> str:
    cleaned = re.sub(r"\s+", " ", title).strip(" #\"'")
    residue = (
        "alright",
        "sure",
        "here's",
        "let's",
        "great question",
        "okay",
    )
    if cleaned.lower().startswith(residue):
        return "Zayn Note"
    return cleaned or "Untitled"


def title_from_artifact_markdown(markdown: str, fallback: str) -> str:
    headings = []
    for line in markdown.splitlines():
        stripped = line.strip()
        if stripped.startswith("### "):
            headings.append(stripped[4:].strip())
        elif stripped.startswith("## "):
            headings.append(stripped[3:].strip())
        elif stripped.startswith("# "):
            headings.append(stripped[2:].strip())
    for heading in headings:
        clean = clean_artifact_title(heading)
        if clean and clean != "Zayn Note":
            return clean
    bold_terms = re.findall(r"^\*\*([^*\n]{2,80})\*\*", markdown, flags=re.M)
    if len(bold_terms) >= 3:
        return "Glossary of Key Terms"
    return clean_artifact_title(fallback)


def unique_child_path(directory: Path, filename: str) -> Path:
    path = directory / filename
    if not path.exists():
        return path
    stem = path.stem
    suffix = path.suffix
    index = 2
    while True:
        candidate = directory / f"{stem} {index}{suffix}"
        if not candidate.exists():
            return candidate
        index += 1


def mirror_artifact(document: dict[str, Any], artifact: dict[str, Any]) -> str | None:
    base = ensure_document_workspace(document)
    if base is None:
        return None
    artifact_type = artifact.get("type") or artifact.get("artifact_type") or "other"
    out_dir = base / "Artifacts" / artifact_folder_name(artifact_type)
    out_dir.mkdir(parents=True, exist_ok=True)
    current_name = artifact_filename(artifact)
    artifact_id = artifact.get("id", "")

    for old in out_dir.glob(f"{artifact_id} - *.md"):
        if old.name != current_name:
            old.unlink()

    out_path = out_dir / current_name
    if out_path.exists():
        try:
            if f"artifact_id: {artifact_id}" not in out_path.read_text(encoding="utf-8"):
                out_path = unique_child_path(out_dir, current_name)
        except OSError:
            out_path = unique_child_path(out_dir, current_name)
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
    if not _mirror_flag("mirror_workspace_memory"):
        return None
    base = ensure_document_workspace(document)
    if base is None:
        return None
    out_path = base / "Workspace Memory.md"
    out_path.write_text(workspace_memory_markdown(document, memory), encoding="utf-8")
    return str(out_path)


def _archive_root() -> Path:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return DATA_DIR / "obsidian_archive" / stamp


def _move_to_archive(path: Path, vault: Path, archive_root: Path, moved: list[dict[str, str]]) -> None:
    if not path.exists():
        return
    rel = path.resolve().relative_to(vault.resolve())
    dest = archive_root / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        if dest.is_dir():
            shutil.rmtree(dest)
        else:
            dest.unlink()
    shutil.move(str(path), str(dest))
    moved.append({"from": str(path), "to": str(dest)})


def _remove_empty_dirs(root: Path) -> None:
    if not root.exists():
        return
    for path in sorted([p for p in root.rglob("*") if p.is_dir()], key=lambda p: len(p.parts), reverse=True):
        try:
            path.rmdir()
        except OSError:
            pass


def cleanup_generated_clutter(*, dry_run: bool = True) -> dict[str, Any]:
    """Archive older Zayn-generated Obsidian clutter outside the vault.

    This intentionally targets only known generated filenames/folders. It does
    not touch user-authored notes unless they live under an old generated path.
    """
    exports = get_settings().get("exports", {})
    vault_setting = exports.get("obsidian_vault_path")
    if not vault_setting:
        return {"status": "error", "message": "No Obsidian vault path is configured.", "moved": []}
    vault = Path(vault_setting).expanduser()
    if not vault.exists():
        return {"status": "error", "message": "Configured Obsidian vault does not exist.", "moved": []}

    archive_root = _archive_root()
    candidates: list[Path] = []
    for name in ["Zayn", "Zane", "Zayn System", "Zane System"]:
        candidates.append(vault / name)
    candidates.extend([
        vault / "working_with_salim.md",
        vault / "Documents" / "Metadata.md",
        vault / "Documents" / "Highlights.md",
    ])
    docs_root = vault / "Documents"
    if docs_root.exists():
        for doc_dir in docs_root.iterdir():
            if not doc_dir.is_dir():
                continue
            candidates.extend([
                doc_dir / "Document.md",
                doc_dir / "Metadata.md",
                doc_dir / "Highlights.md",
                doc_dir / "Workspace Memory.md",
                doc_dir / "Miss List.md",
                doc_dir / "Tasks.md",
                doc_dir / "Conversations",
            ])
            artifacts = doc_dir / "Artifacts"
            if artifacts.exists():
                for child in artifacts.iterdir():
                    if child.is_dir() and not any(child.iterdir()):
                        candidates.append(child)

    existing = []
    seen: set[Path] = set()
    for path in candidates:
        try:
            resolved = path.resolve()
        except OSError:
            continue
        if resolved in seen or not path.exists():
            continue
        seen.add(resolved)
        existing.append(path)

    if dry_run:
        return {
            "status": "ok",
            "dry_run": True,
            "archive_root": str(archive_root),
            "candidates": [str(path) for path in existing],
            "moved": [],
        }

    moved: list[dict[str, str]] = []
    archive_root.mkdir(parents=True, exist_ok=True)
    for path in existing:
        try:
            _move_to_archive(path, vault, archive_root, moved)
        except OSError:
            continue
    _remove_empty_dirs(vault / "Documents")
    return {
        "status": "ok",
        "dry_run": False,
        "archive_root": str(archive_root),
        "moved": moved,
    }


def normalize_existing_artifact_filenames(*, dry_run: bool = True) -> dict[str, Any]:
    exports = get_settings().get("exports", {})
    vault_setting = exports.get("obsidian_vault_path")
    if not vault_setting:
        return {"status": "error", "message": "No Obsidian vault path is configured.", "renamed": []}
    vault = Path(vault_setting).expanduser()
    docs_root = vault / "Documents"
    if not docs_root.exists():
        return {"status": "ok", "dry_run": dry_run, "renamed": []}
    renamed: list[dict[str, str]] = []
    pattern = re.compile(r"^art_[0-9]{8}_[0-9]{6}_[A-Za-z0-9]+ - (.+)\.md$")
    for path in docs_root.rglob("Artifacts/**/*.md"):
        match = pattern.match(path.name)
        if not match and not path.stem.lower().startswith(("alright", "sure", "here's", "lets", "let’s", "okay", "zayn note")):
            continue
        fallback_title = match.group(1) if match else path.stem
        try:
            title = title_from_artifact_markdown(path.read_text(encoding="utf-8"), fallback_title)
        except OSError:
            title = clean_artifact_title(fallback_title)
        title = safe_filename(title, "Artifact")
        target = unique_child_path(path.parent, f"{title}.md")
        renamed.append({"from": str(path), "to": str(target)})
        if not dry_run:
            path.rename(target)
    return {"status": "ok", "dry_run": dry_run, "renamed": renamed}
