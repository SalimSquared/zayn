"""Project-scoped context assembly for Zayn chat."""

from __future__ import annotations

import re
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from engine.assistant.obsidian_search import configured_vault_path
from engine.projects import context_pack, memory_store, store
from engine.projects.models import ProjectSourceSummary, ZaynProject
from engine.storage import document_store

MAX_PROJECT_FILE_CHARS = 4000
MAX_NOTE_CHARS = 1600
MAX_SEGMENT_CHARS = 900


@dataclass
class ProjectContextItem:
    title: str
    path: str = ""
    kind: str = "note"
    excerpt: str = ""
    document_id: str = ""
    score: int = 0


@dataclass
class ProjectContextBundle:
    project: ZaynProject
    project_markdown: str = ""
    instructions: str = ""
    working_memory: str = ""
    sources_markdown: str = ""
    accepted_memory: list[Any] = field(default_factory=list)
    context_pack: dict[str, Any] | None = None
    source_summaries: list[ProjectSourceSummary] = field(default_factory=list)
    active_source: ProjectSourceSummary | None = None
    project_notes: list[ProjectContextItem] = field(default_factory=list)
    source_segments: list[ProjectContextItem] = field(default_factory=list)
    knowledge_notes: list[ProjectContextItem] = field(default_factory=list)
    selected_context: dict[str, Any] | None = None
    trace: dict[str, Any] = field(default_factory=dict)


def _vault_root() -> Path | None:
    return configured_vault_path()


def _safe_vault_path(relative_path: str) -> Path | None:
    vault = _vault_root()
    if not vault or not relative_path:
        return None
    path = (vault / relative_path).resolve()
    if vault not in [path, *path.parents]:
        raise ValueError("Project path escaped the configured Obsidian vault.")
    return path


def _read_project_file(relative_path: str, limit: int = MAX_PROJECT_FILE_CHARS) -> str:
    try:
        path = _safe_vault_path(relative_path)
    except ValueError:
        return ""
    if not path or not path.exists() or not path.is_file():
        return ""
    try:
        text = path.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return ""
    return _compact(text, limit)


def _compact(text: str, limit: int) -> str:
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(text) <= limit:
        return text
    return text[:limit].rstrip() + "\n… [truncated]"


def _terms(text: str) -> list[str]:
    stop = {
        "about", "after", "again", "because", "before", "between", "could",
        "does", "from", "have", "into", "this", "that", "what", "when",
        "where", "which", "with", "would", "should", "project", "source",
        "sources", "zayn", "salim",
    }
    raw = re.findall(r"[\w\u0600-\u06FF'’.-]{3,}", text.lower())
    out: list[str] = []
    seen: set[str] = set()
    for term in raw:
        term = term.strip(".,;:!?()[]{}\"'")
        if len(term) < 3 or term in stop or term in seen:
            continue
        seen.add(term)
        out.append(term)
    return out[:24]


def _score(text: str, query_terms: list[str], path: str = "") -> int:
    haystack = f"{path}\n{text}".lower()
    score = 0
    for term in query_terms:
        if term in path.lower():
            score += 8
        score += min(haystack.count(term), 10)
    return score


def _title_from_markdown(path: Path, text: str) -> str:
    for line in text.splitlines()[:60]:
        stripped = line.strip()
        if stripped.startswith("#"):
            return stripped.lstrip("#").strip() or path.stem
    return path.stem


def _snippet(text: str, query_terms: list[str], limit: int = MAX_NOTE_CHARS) -> str:
    lowered = text.lower()
    index = -1
    for term in query_terms:
        index = lowered.find(term)
        if index >= 0:
            break
    if index < 0:
        index = 0
    start = max(0, index - limit // 4)
    return _compact(text[start:start + limit], limit)


def _iter_project_markdown_files(project: ZaynProject) -> list[Path]:
    vault = _vault_root()
    if not vault:
        return []
    root = _safe_vault_path(project.vault_path)
    if not root or not root.exists():
        return []
    paths: list[Path] = []
    allowed_folder_names = {"Sources", "Notes", "Glossaries", "Syntheses", "Questions", "Outputs"}
    for path in root.rglob("*.md"):
        if path.name in {"Project.md", "Instructions.md", "Sources.md", "Working Memory.md"}:
            continue
        relative_parts = path.relative_to(root).parts
        if relative_parts and relative_parts[0] in allowed_folder_names:
            paths.append(path)
    return paths[:250]


def _project_note_matches(project: ZaynProject, query_terms: list[str], limit: int = 6) -> list[ProjectContextItem]:
    vault = _vault_root()
    if not vault:
        return []
    items: list[ProjectContextItem] = []
    for path in _iter_project_markdown_files(project):
        try:
            text = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        relative = str(path.relative_to(vault))
        score = _score(text, query_terms, relative)
        if score <= 0:
            continue
        items.append(ProjectContextItem(
            title=_title_from_markdown(path, text),
            path=relative,
            kind="project_note",
            excerpt=_snippet(text, query_terms),
            score=score,
        ))
    return sorted(items, key=lambda item: item.score, reverse=True)[:limit]


def _segments_for_document(document_id: str) -> list[dict[str, Any]]:
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        return []
    if entry.get("import_mode") == "large_document":
        return document_store.ready_section_segments(document_id, include_skipped=False)
    try:
        parsed = document_store.load_extracted_json(entry.get("extracted_json_path") or "")
    except Exception:
        return []
    return [item for item in parsed.get("segments", []) if not item.get("is_skipped")]


def _segment_text(segment: dict[str, Any]) -> str:
    return " ".join(str(segment.get("display_text") or segment.get("original_text") or "").split())


def _source_segments(
    sources: list[ProjectSourceSummary],
    query_terms: list[str],
    *,
    active_document_id: str | None = None,
    limit: int = 8,
) -> list[ProjectContextItem]:
    items: list[ProjectContextItem] = []
    ordered_sources = sorted(
        sources,
        key=lambda item: 0 if item.document_id == active_document_id else 1,
    )
    for source in ordered_sources:
        for segment in _segments_for_document(source.document_id)[:1500]:
            text = _segment_text(segment)
            if len(text) < 40:
                continue
            score = _score(text, query_terms, source.title)
            if source.document_id == active_document_id:
                score += 5
            if score <= 0 and active_document_id != source.document_id:
                continue
            page = segment.get("page_number")
            label = f"{source.title}" + (f", p. {page}" if page else "")
            items.append(ProjectContextItem(
                title=label,
                kind="document_segment",
                excerpt=_compact(text, MAX_SEGMENT_CHARS),
                document_id=source.document_id,
                path=source.source_note_path or source.project_source_path,
                score=score,
            ))
    return sorted(items, key=lambda item: item.score, reverse=True)[:limit]


def _knowledge_matches(query: str, query_terms: list[str], limit: int = 5) -> list[ProjectContextItem]:
    vault = _vault_root()
    if not vault:
        return []
    knowledge = vault / "02 Knowledge"
    if not knowledge.exists() or not knowledge.is_dir():
        return []
    items: list[ProjectContextItem] = []
    for path in knowledge.rglob("*.md"):
        if ".obsidian" in path.parts:
            continue
        try:
            if path.stat().st_size > 500_000:
                continue
            text = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        relative = str(path.relative_to(vault))
        score = _score(text, query_terms, relative)
        if score <= 0:
            continue
        items.append(ProjectContextItem(
            title=_title_from_markdown(path, text),
            path=relative,
            kind="knowledge_note",
            excerpt=_snippet(text, query_terms),
            score=score,
        ))
    return sorted(items, key=lambda item: item.score, reverse=True)[:limit]


def build_project_context_bundle(
    *,
    project_id: str,
    user_message: str,
    active_document_id: str | None = None,
    selected_context: dict[str, Any] | None = None,
    conversation_id: str | None = None,
) -> ProjectContextBundle:
    del conversation_id
    project = store.get_project(project_id)
    if not project:
        raise ValueError(f"Project not found: {project_id}")

    query_material = " ".join([
        user_message,
        project.active_question,
        project.purpose_raw,
        " ".join(source.title for source in project.source_summaries),
        " ".join(" ".join(source.key_terms[:6]) for source in project.source_summaries),
    ])
    query_terms = _terms(query_material)
    active_source = next((source for source in project.source_summaries if source.document_id == active_document_id), None)

    project_markdown = _read_project_file(project.project_note_path)
    instructions = project.instructions.strip() or _read_project_file(project.instructions_path, 8000)
    working_memory = _read_project_file(project.working_memory_path)
    sources_markdown = _read_project_file(project.sources_index_path)
    accepted_memory = memory_store.list_memory(project_id)
    pack = context_pack.load_context_pack(project_id)
    project_notes = _project_note_matches(project, query_terms)
    source_segments = _source_segments(project.source_summaries, query_terms, active_document_id=active_document_id)
    knowledge_notes = _knowledge_matches(user_message, query_terms)

    if selected_context and selected_context.get("text"):
        # Selected text is passed separately to the prompt; reduce broad segments
        # so the quoted passage remains first-class.
        source_segments = source_segments[:4]

    trace = {
        "project_id": project.project_id,
        "project_title": project.title,
        "project_instructions_used": bool(instructions.strip()),
        "project_working_memory_used": bool(working_memory.strip()),
        "project_sources_count": len(project.source_summaries),
        "active_question": project.active_question,
        "accepted_memory_count": len(accepted_memory),
        "context_pack_used": bool(pack),
        "active_document_id": active_document_id or "",
        "active_source_title": active_source.title if active_source else "",
        "project_note_snippets_count": len(project_notes),
        "source_segments_count": len(source_segments),
        "knowledge_notes_count": len(knowledge_notes),
        "selected_context_used": bool(selected_context and selected_context.get("text")),
        "context_sources": [
            "project_instructions",
            "working_memory" if working_memory.strip() else "",
            "accepted_memory" if accepted_memory else "",
            "context_pack" if pack else "",
            "project_sources" if project.source_summaries else "",
            "project_notes" if project_notes else "",
            "document_segments" if source_segments else "",
            "universal_knowledge" if knowledge_notes else "",
        ],
    }
    trace["context_sources"] = [item for item in trace["context_sources"] if item]
    return ProjectContextBundle(
        project=project,
        project_markdown=project_markdown,
        instructions=instructions,
        working_memory=working_memory,
        sources_markdown=sources_markdown,
        accepted_memory=accepted_memory,
        context_pack=pack,
        source_summaries=project.source_summaries,
        active_source=active_source,
        project_notes=project_notes,
        source_segments=source_segments,
        knowledge_notes=knowledge_notes,
        selected_context=selected_context,
        trace=trace,
    )


def bundle_to_prompt_context(bundle: ProjectContextBundle) -> str:
    lines: list[str] = [
        "PROJECT:",
        f"Title: {bundle.project.title}",
        f"Project ID: {bundle.project.project_id}",
        f"Purpose: {bundle.project.purpose_raw or bundle.project.description or 'Not defined yet.'}",
        f"Active question: {bundle.project.active_question or 'Not set yet.'}",
        "",
        "PROJECT CONTEXT PACK:",
        "---",
        json.dumps({
            key: bundle.context_pack.get(key)
            for key in ("title", "purpose", "active_question", "key_terms", "key_concepts", "open_questions", "updated_at")
        }, ensure_ascii=False, indent=2) if bundle.context_pack else "No context pack is available. Use project files and retrieval snippets directly.",
        "---",
        "The context pack is routing/context compression, not source evidence.",
        "",
        "PROJECT INSTRUCTIONS:",
        "---",
        bundle.instructions or "No project instructions have been saved yet.",
        "---",
        "",
        "PROJECT WORKING MEMORY:",
        "---",
        bundle.working_memory or "Working Memory.md is empty or not available. Treat this as continuity only, not proof.",
        "---",
        "",
        "ACCEPTED PROJECT MEMORY OBJECTS:",
        "---",
    ]
    if bundle.accepted_memory:
        for item in bundle.accepted_memory[:30]:
            lines.append(f"- [{item.type}; {item.confidence}; {item.status}] {item.content}")
    else:
        lines.append("No accepted structured project memory has been saved yet.")
    lines.extend([
        "---",
        "Treat project memory as continuity and planning state, not source evidence.",
        "",
        "PROJECT SOURCES:",
        "---",
    ])
    if bundle.source_summaries:
        for source in bundle.source_summaries:
            active = " active source" if bundle.active_source and source.document_id == bundle.active_source.document_id else ""
            meta = [source.source_type, f"{source.page_count} pages" if source.page_count else "", source.source_role]
            lines.append(f"- {source.title} [{', '.join(part for part in meta if part)}]{active}; document_id={source.document_id}")
    else:
        lines.append("No sources have been linked to this project yet.")
    if bundle.sources_markdown:
        lines.extend(["", "Sources.md excerpt:", bundle.sources_markdown])
    lines.extend(["---", ""])

    if bundle.project_notes:
        lines.extend(["RELEVANT PROJECT SOURCE NOTES / GLOSSARIES:", "---"])
        for item in bundle.project_notes:
            lines.extend([f"- {item.title} ({item.path})", item.excerpt, ""])
        lines.extend(["---", ""])

    if bundle.source_segments:
        lines.extend(["RELEVANT PARSED PROJECT SOURCE SEGMENTS:", "---"])
        for item in bundle.source_segments:
            lines.extend([f"- {item.title} [document_id={item.document_id}]", item.excerpt, ""])
        lines.extend(["---", ""])

    if bundle.knowledge_notes:
        lines.extend(["RELEVANT UNIVERSAL KNOWLEDGE NOTES:", "---"])
        for item in bundle.knowledge_notes:
            lines.extend([f"- {item.title} ({item.path})", item.excerpt, ""])
        lines.extend([
            "---",
            "Use these as reusable local knowledge notes. Do not treat them as external citations.",
            "",
        ])
    return "\n".join(lines)
