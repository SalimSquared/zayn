from __future__ import annotations

import shutil
import re
from pathlib import Path

from engine.projects.models import ProjectMemoryObject, ProjectSourceSummary, ZaynProject
from engine.settings.local_settings import get_settings
from engine.storage.obsidian_workspace import clean_source_title, obsidian_enabled, safe_filename


def vault_root() -> Path | None:
    exports = get_settings().get("exports", {})
    vault = exports.get("obsidian_vault_path")
    if not obsidian_enabled() or not vault:
        return None
    return Path(vault).expanduser()


def _absolute(relative_path: str) -> Path | None:
    root = vault_root()
    if root is None:
        return None
    out = (root / relative_path).resolve()
    if root.resolve() not in [out, *out.parents]:
        raise ValueError("Project path escaped the configured Obsidian vault.")
    return out


def _write_if_missing(relative_path: str, content: str) -> str | None:
    path = _absolute(relative_path)
    if path is None:
        return None
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        path.write_text(content.rstrip() + "\n", encoding="utf-8")
    return str(path)


def _managed_replace(current: str, marker: str, content: str) -> str:
    start = f"<!-- ZAYN:{marker}_START -->"
    end = f"<!-- ZAYN:{marker}_END -->"
    block = f"{start}\n{content.rstrip()}\n{end}"
    if start not in current or end not in current:
        return current.rstrip() + f"\n\n{block}\n"
    before, rest = current.split(start, 1)
    _old, after = rest.split(end, 1)
    return before + block + after


def _write_managed(relative_path: str, base_content: str, marker: str, content: str) -> str | None:
    path = _absolute(relative_path)
    if path is None:
        return None
    path.parent.mkdir(parents=True, exist_ok=True)
    current = path.read_text(encoding="utf-8") if path.exists() else base_content.rstrip() + "\n"
    path.write_text(_managed_replace(current, marker, content), encoding="utf-8")
    return str(path)


def source_note_link(summary: ProjectSourceSummary) -> str:
    if summary.project_source_path:
        return f"[[{Path(summary.project_source_path).stem}]]"
    if summary.source_note_path:
        return f"[[{Path(summary.source_note_path).stem}]]"
    return summary.title


def project_source_pack_relative(project: ZaynProject, summary: ProjectSourceSummary) -> str:
    source_folder = safe_filename(clean_source_title(summary.title or summary.original_filename), "Source")
    return f"{project.vault_path}/Sources/{source_folder}"


def project_source_note_relative(project: ZaynProject, summary: ProjectSourceSummary) -> str:
    folder = project_source_pack_relative(project, summary)
    return f"{folder}/{Path(folder).name}.md"


def ensure_project_source_pack(project: ZaynProject, summary: ProjectSourceSummary) -> str | None:
    folder_rel = project_source_pack_relative(project, summary)
    note_rel = project_source_note_relative(project, summary)
    folder = _absolute(folder_rel)
    note = _absolute(note_rel)
    if folder is None or note is None:
        return None
    folder.mkdir(parents=True, exist_ok=True)
    pdf_link = ""
    if summary.source_type == "pdf":
        pdf_dir = folder / "PDF"
        pdf_dir.mkdir(parents=True, exist_ok=True)
        source_pdf = Path(summary.stored_source_path)
        pdf_name = f"{folder.name}.pdf"
        copied_pdf = pdf_dir / pdf_name
        if source_pdf.exists() and source_pdf.is_file() and not copied_pdf.exists():
            try:
                shutil.copy2(source_pdf, copied_pdf)
            except OSError:
                pass
        pdf_link = f"Original PDF: [[PDF/{pdf_name}]]"
    if not note.exists():
        note.write_text(
            "\n".join([
                f"# {safe_filename(summary.title, 'Source')}",
                "",
                "---",
                "type: source",
                f"source_type: {summary.source_type}",
                "status: reading",
                "created_by: Zayn",
                f"project: {project.title}",
                f"project_id: {project.project_id}",
                f"zayn_document_id: {summary.document_id}",
                f"original_file_name: {summary.original_filename}",
                f"page_count: {summary.page_count or ''}",
                f"source_role: {summary.source_role or 'core'}",
                "---",
                "",
                "Project: [[Project]]",
                "",
                pdf_link,
                "",
                "## Why This Source Matters",
                "",
                summary.short_description or "Zayn has not summarized this source yet.",
                "",
                "## Intake",
                "",
                f"- Page count: {summary.page_count or 'n/a'}",
                f"- Author: {summary.detected_author or 'unknown'}",
                f"- Parser: {summary.parser or 'n/a'}",
                f"- Role: {summary.source_role or 'core'}",
                "",
                "## Notes From This Source",
                "",
                "<!-- ZAYN:NOTES_CREATED_START -->",
                "<!-- ZAYN:NOTES_CREATED_END -->",
                "",
                "## Knowledge Links",
                "",
                "<!-- ZAYN:KNOWLEDGE_LINKS_START -->",
                "<!-- ZAYN:KNOWLEDGE_LINKS_END -->",
            ]),
            encoding="utf-8",
        )
    return note_rel


def sources_markdown(project: ZaynProject) -> str:
    if not project.source_summaries:
        return "Zayn has not added sources to this project yet."
    lines: list[str] = []
    for item in project.source_summaries:
        project_source = item.project_source_path or project_source_note_relative(project, item)
        meta = [
            item.source_type,
            f"{item.page_count} pages" if item.page_count else "",
            item.parser or "",
        ]
        meta_text = " · ".join(part for part in meta if part)
        lines.extend([
            f"- [[{Path(project_source).stem}]] — added during project creation. Role: {item.source_role or 'core'}. Status: needs reading.",
            f"  - Title: {item.title}",
            f"  - Original file: {item.original_filename}",
            f"  - Type: {meta_text or item.file_type}",
            f"  - Zayn document ID: `{item.document_id}`",
        ])
        if item.detected_author:
            lines.append(f"  - Author: {item.detected_author}")
        if item.short_description:
            lines.append(f"  - Intake: {item.short_description}")
        if item.rough_topic:
            lines.append(f"  - Rough topic: {item.rough_topic}")
        if item.key_terms:
            lines.append(f"  - Key terms: {', '.join(item.key_terms)}")
    return "\n".join(lines)


def _active_question(project: ZaynProject) -> str:
    return project.active_question.strip() or "Not set yet."


def project_note_markdown(project: ZaynProject) -> str:
    purpose = project.purpose_raw.strip() or "Not defined yet."
    return "\n".join([
        f"# {project.title}",
        "",
        "---",
        "type: project",
        "status: active",
        "created_by: Zayn",
        f"project_id: {project.project_id}",
        "---",
        "",
        "## Purpose",
        "",
        "<!-- ZAYN:PURPOSE_START -->",
        purpose,
        "<!-- ZAYN:PURPOSE_END -->",
        "",
        "## Project Instructions",
        "",
        "See [[Instructions]]",
        "",
        "## Working Memory",
        "",
        "See [[Working Memory]]",
        "",
        "## Sources",
        "",
        "See [[Sources]]",
        "",
        "## Current Active Question",
        "",
        "<!-- ZAYN:ACTIVE_QUESTION_START -->",
        _active_question(project),
        "<!-- ZAYN:ACTIVE_QUESTION_END -->",
        "",
        "## Project Map",
        "",
        "<!-- ZAYN:PROJECT_MAP_START -->",
        "No project map has been created yet.",
        "<!-- ZAYN:PROJECT_MAP_END -->",
        "",
        "## Key Terms",
        "",
        "<!-- ZAYN:KEY_TERMS_START -->",
        "No key terms have been promoted yet.",
        "<!-- ZAYN:KEY_TERMS_END -->",
        "",
        "## Key Concepts",
        "",
        "<!-- ZAYN:KEY_CONCEPTS_START -->",
        "No key concepts have been promoted yet.",
        "<!-- ZAYN:KEY_CONCEPTS_END -->",
        "",
        "## Syntheses",
        "",
        "<!-- ZAYN:SYNTHESES_START -->",
        "No project syntheses have been created yet.",
        "<!-- ZAYN:SYNTHESES_END -->",
        "",
        "## Open Questions",
        "",
        "<!-- ZAYN:OPEN_QUESTIONS_START -->",
        "No project questions have been added yet.",
        "<!-- ZAYN:OPEN_QUESTIONS_END -->",
    ])


def instructions_markdown(project: ZaynProject) -> str:
    instructions = project.instructions.rstrip()
    if project.instructions_mode == "exact":
        body = instructions or "No user-provided instructions have been saved yet."
        return f"# Instructions\n\n## User-Provided Instructions\n\n{body}\n"
    body = instructions or "\n".join([
        "## Project Purpose",
        "",
        project.purpose_raw.strip() or "Not defined yet.",
        "",
        "## How Zayn Should Help",
        "",
        "No generated project instructions have been saved yet.",
        "",
        "## How Zayn Should Use Sources",
        "",
        "No source-use rules have been generated yet.",
        "",
        "## How Zayn Should Create Notes",
        "",
        "No note-making rules have been generated yet.",
        "",
        "## Important Distinctions to Preserve",
        "",
        "No distinctions have been identified yet.",
        "",
        "## Things to Avoid",
        "",
        "No avoid rules have been generated yet.",
        "",
        "## Preferred Outputs",
        "",
        "No preferred outputs have been set yet.",
        "",
        "## Memory Update Rules",
        "",
        "No project memory rules have been set yet.",
    ])
    if body.lstrip().startswith("# Instructions"):
        return body.rstrip() + "\n"
    return f"# Instructions\n\n{body}\n"


def sources_index_markdown(project: ZaynProject) -> str:
    return "\n".join([
        "# Sources",
        "",
        "## Core Sources",
        "",
        "<!-- ZAYN:CORE_SOURCES_START -->",
        sources_markdown(project),
        "<!-- ZAYN:CORE_SOURCES_END -->",
        "",
        "## Supporting Sources",
        "",
        "<!-- ZAYN:SUPPORTING_SOURCES_START -->",
        "No supporting sources have been added yet.",
        "<!-- ZAYN:SUPPORTING_SOURCES_END -->",
        "",
        "## Source Gaps",
        "",
        "<!-- ZAYN:SOURCE_GAPS_START -->",
        "No source gaps have been identified yet.",
        "<!-- ZAYN:SOURCE_GAPS_END -->",
    ])


def working_memory_markdown(project: ZaynProject) -> str:
    return "\n".join([
        "# Working Memory",
        "",
        "This file stores project-specific working memory. It is separate from Salim's general personal context.",
        "",
        "## Project Brief",
        "",
        project.purpose_raw.strip() or "Not defined yet.",
        "",
        "## Current Understanding",
        "",
        "<!-- ZAYN:CURRENT_UNDERSTANDING_START -->",
        "No project understanding has been built yet.",
        "<!-- ZAYN:CURRENT_UNDERSTANDING_END -->",
        "",
        "## Key Distinctions",
        "",
        "<!-- ZAYN:KEY_DISTINCTIONS_START -->",
        "No key distinctions have been saved yet.",
        "<!-- ZAYN:KEY_DISTINCTIONS_END -->",
        "",
        "## Important Claims",
        "",
        "<!-- ZAYN:IMPORTANT_CLAIMS_START -->",
        "No important claims have been saved yet.",
        "<!-- ZAYN:IMPORTANT_CLAIMS_END -->",
        "",
        "## Open Questions",
        "",
        "<!-- ZAYN:OPEN_QUESTIONS_START -->",
        "No open questions have been saved yet.",
        "<!-- ZAYN:OPEN_QUESTIONS_END -->",
        "",
        "## Decisions Made",
        "",
        "<!-- ZAYN:DECISIONS_START -->",
        "No project decisions have been saved yet.",
        "<!-- ZAYN:DECISIONS_END -->",
        "",
        "## Source Roles",
        "",
        "<!-- ZAYN:SOURCE_ROLES_START -->",
        "No source roles have been assigned yet.",
        "<!-- ZAYN:SOURCE_ROLES_END -->",
        "",
        "## Terms / Concepts to Track",
        "",
        "<!-- ZAYN:TERMS_CONCEPTS_START -->",
        "No terms or concepts have been promoted yet.",
        "<!-- ZAYN:TERMS_CONCEPTS_END -->",
        "",
        "## Cautions",
        "",
        "<!-- ZAYN:CAUTIONS_START -->",
        "No project cautions have been saved yet.",
        "<!-- ZAYN:CAUTIONS_END -->",
    ])


def ensure_project_workspace(project: ZaynProject) -> dict[str, str | None]:
    project_note = _write_if_missing(
        project.project_note_path,
        project_note_markdown(project),
    )
    instructions = _write_if_missing(
        project.instructions_path,
        instructions_markdown(project),
    )
    memory = _write_if_missing(
        project.working_memory_path,
        working_memory_markdown(project),
    )
    for summary in project.source_summaries:
        ensure_project_source_pack(project, summary)
    sources = _write_if_missing(project.sources_index_path, sources_index_markdown(project))
    update_project_sources(project)
    return {
        "project_note": project_note,
        "instructions": instructions,
        "sources": sources,
        "working_memory": memory,
    }


def update_project_instructions(project: ZaynProject) -> str | None:
    path = _absolute(project.instructions_path)
    if path is None:
        return None
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(instructions_markdown(project), encoding="utf-8")
    ensure_project_workspace(project)
    return str(path)


def update_project_sources(project: ZaynProject) -> str | None:
    for summary in project.source_summaries:
        ensure_project_source_pack(project, summary)
    return _write_managed(
        project.sources_index_path,
        sources_index_markdown(project),
        "CORE_SOURCES",
        sources_markdown(project),
    )


def update_project_note(project: ZaynProject) -> str | None:
    path = _write_managed(
        project.project_note_path,
        project_note_markdown(project),
        "PURPOSE",
        project.purpose_raw.strip() or "Not defined yet.",
    )
    _write_managed(project.project_note_path, project_note_markdown(project), "ACTIVE_QUESTION", _active_question(project))
    map_path = _absolute(project.project_map_path)
    project_map_text = "See [[Project Map]]" if map_path and map_path.exists() else "No project map has been created yet."
    _write_managed(project.project_note_path, project_note_markdown(project), "PROJECT_MAP", project_map_text)
    return path


def update_project_active_question(project: ZaynProject) -> str | None:
    return _write_managed(
        project.project_note_path,
        project_note_markdown(project),
        "ACTIVE_QUESTION",
        _active_question(project),
    )


def update_project_source_role(project: ZaynProject, document_id: str) -> str | None:
    source = next((item for item in project.source_summaries if item.document_id == document_id), None)
    if not source:
        return None
    update_project_sources(project)
    note_rel = source.project_source_path or project_source_note_relative(project, source)
    note = _absolute(note_rel)
    if note and note.exists():
        current = note.read_text(encoding="utf-8")
        if "source_role:" in current:
            current = re.sub(r"(?m)^source_role:.*$", f"source_role: {source.source_role or 'unclassified'}", current)
        else:
            current = current.replace("---\n\nProject:", f"source_role: {source.source_role or 'unclassified'}\n---\n\nProject:", 1)
        current = _managed_replace(
            current,
            "SOURCE_ROLE",
            f"Role: {source.source_role or 'unclassified'}",
        )
        note.write_text(current, encoding="utf-8")
        return str(note)
    return None


def _memory_lines(items: list[ProjectMemoryObject], *types: str) -> str:
    filtered = [item for item in items if item.type in types and item.status != "archived"]
    if not filtered:
        return "No items saved yet."
    lines: list[str] = []
    for item in sorted(filtered, key=lambda value: value.created_at):
        status = "" if item.status == "active" else f" ({item.status})"
        confidence = f" — confidence: {item.confidence}" if item.confidence != "medium" else ""
        lines.append(f"- {item.content}{status}{confidence}")
    return "\n".join(lines)


def sync_working_memory(project: ZaynProject, items: list[ProjectMemoryObject]) -> str | None:
    path = _absolute(project.working_memory_path)
    if path is None:
        return None
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        path.write_text(working_memory_markdown(project), encoding="utf-8")
    updates = {
        "CURRENT_UNDERSTANDING": _memory_lines(items, "project_brief", "current_understanding"),
        "KEY_DISTINCTIONS": _memory_lines(items, "distinction"),
        "IMPORTANT_CLAIMS": _memory_lines(items, "claim"),
        "OPEN_QUESTIONS": _memory_lines(items, "open_question"),
        "DECISIONS": _memory_lines(items, "decision", "output_goal", "user_preference", "todo"),
        "SOURCE_ROLES": _memory_lines(items, "source_role"),
        "TERMS_CONCEPTS": _memory_lines(items, "term_to_track", "concept_to_track"),
        "CAUTIONS": _memory_lines(items, "caution"),
    }
    current = path.read_text(encoding="utf-8")
    for marker, content in updates.items():
        current = _managed_replace(current, marker, content)
    path.write_text(current, encoding="utf-8")
    return str(path)


def apply_project_map(project: ZaynProject, markdown: str) -> str | None:
    path = _absolute(project.project_map_path)
    if path is None:
        return None
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(markdown.rstrip() + "\n", encoding="utf-8")
    _write_managed(
        project.project_note_path,
        project_note_markdown(project),
        "PROJECT_MAP",
        "See [[Project Map]]",
    )
    return str(path)


def project_conversation_filename(conversation: dict) -> str:
    title = safe_filename(conversation.get("title") or "New chat", "New chat")
    return f"{conversation['id']} - {title}.md"


def project_conversation_markdown(project: ZaynProject, conversation: dict) -> str:
    title = conversation.get("title") or "New chat"
    lines = [
        "---",
        "type: zayn-project-conversation",
        f"project_id: {project.project_id}",
        f"conversation_id: {conversation['id']}",
        f'title: "{title}"',
        f"created_at: {conversation.get('created_at', '')}",
        f"updated_at: {conversation.get('updated_at', '')}",
        "---",
        "",
        f"# {title}",
        "",
        "Project: [[Project]]",
        "",
    ]
    active_document_id = conversation.get("active_document_id")
    if active_document_id:
        source = next((item for item in project.source_summaries if item.document_id == active_document_id), None)
        if source:
            lines.extend([f"Active source: [[{Path(source.project_source_path or source.source_note_path).stem}]]", ""])
    if conversation.get("summary"):
        lines.extend(["## Thread Summary", "", conversation.get("summary", ""), ""])
    lines.extend(["## Conversation", ""])
    for message in conversation.get("messages", []):
        speaker = "Zayn" if message.get("role") == "assistant" else message.get("role", "user").title()
        lines.extend([
            f"## {speaker} - {message.get('created_at', '')}",
            "",
            message.get("content", ""),
            "",
        ])
        trace = (message.get("metadata") or {}).get("context_trace") or {}
        if trace:
            sources = trace.get("context_sources") or []
            if sources:
                lines.extend([f"_Used: {', '.join(sources)}_", ""])
    return "\n".join(lines).rstrip() + "\n"


def mirror_project_conversation(project: ZaynProject, conversation: dict) -> str | None:
    if not get_settings().get("exports", {}).get("mirror_conversations"):
        return None
    root = _absolute(project.vault_path)
    if root is None:
        return None
    conv_dir = root / "Conversations"
    conv_dir.mkdir(parents=True, exist_ok=True)
    current_name = project_conversation_filename(conversation)
    for old in conv_dir.glob(f"{conversation['id']} - *.md"):
        if old.name != current_name:
            old.unlink()
    out_path = conv_dir / current_name
    out_path.write_text(project_conversation_markdown(project, conversation), encoding="utf-8")
    return str(out_path)
