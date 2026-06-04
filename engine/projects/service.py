from __future__ import annotations

import re
from pathlib import Path

from engine.projects import store
from engine.projects.models import ProjectSourceSummary, ZaynProject
from engine.projects.obsidian_project_writer import (
    ensure_project_workspace,
    project_source_note_relative,
    update_project_active_question,
    update_project_note,
    update_project_instructions,
    update_project_source_role,
    update_project_sources,
)
from engine.storage import document_store
from engine.storage.obsidian_workspace import clean_source_title, source_note_path
from engine.settings.local_settings import get_settings


def _vault_relative(path) -> str:
    if not path:
        return ""
    vault = get_settings().get("exports", {}).get("obsidian_vault_path")
    if not vault:
        return str(path)
    try:
        return str(path.resolve().relative_to(Path(vault).expanduser().resolve()))
    except Exception:
        return str(path)


def _extract_key_terms(entry: dict, limit: int = 8) -> list[str]:
    title = clean_source_title(entry.get("original_filename") or "")
    tokens = re.findall(r"\b[A-Z][A-Za-z'’-]{3,}\b|\b[a-zA-Z]{7,}\b", title)
    seen: set[str] = set()
    out: list[str] = []
    for token in tokens:
        normalized = token.strip(".,;:").lower()
        if normalized in seen:
            continue
        seen.add(normalized)
        out.append(token.strip(".,;:"))
        if len(out) >= limit:
            break
    return out


def _first_meaningful_description(entry: dict) -> str:
    try:
        if entry.get("import_mode") == "large_document":
            segments = document_store.ready_section_segments(entry["document_id"], include_skipped=False)
        else:
            parsed = document_store.load_extracted_json(entry.get("extracted_json_path", ""))
            segments = parsed.get("segments", [])
    except Exception:
        return ""
    for segment in segments:
        text = " ".join(str(segment.get("display_text") or segment.get("original_text") or "").split())
        lower = text.lower()
        if len(text) < 80:
            continue
        if any(term in lower for term in ("isbn", "copyright", "all rights reserved", "publisher")):
            continue
        return text[:320]
    return ""


def _detected_author(entry: dict) -> str:
    # V1 keeps author detection intentionally conservative. Future parser
    # metadata can populate this without guessing from noisy title pages.
    return str(entry.get("author") or "").strip()


def source_summary_from_document(entry: dict) -> ProjectSourceSummary:
    source_note = source_note_path(entry)
    source_kind = entry.get("source_kind") or (
        "text" if str(entry.get("stored_pdf_path") or "").lower().endswith(".txt") else "pdf"
    )
    title = clean_source_title(entry.get("original_filename") or entry.get("title") or "Source")
    return ProjectSourceSummary(
        document_id=entry["document_id"],
        title=title,
        original_filename=entry.get("original_filename") or title,
        file_type=Path(entry.get("stored_pdf_path") or "").suffix.lower().lstrip(".") or source_kind,
        stored_source_path=str(document_store.resolve_repo_path(entry.get("stored_pdf_path") or "")),
        source_type="pasted text" if source_kind == "text" else "pdf",
        page_count=entry.get("page_count"),
        parser=entry.get("parser"),
        segment_count=entry.get("segment_count"),
        detected_author=_detected_author(entry),
        short_description=_first_meaningful_description(entry),
        source_role="core",
        rough_topic=title,
        key_terms=_extract_key_terms(entry),
        source_note_path=_vault_relative(source_note),
        created_at=entry.get("created_at") or store.utc_now_iso(),
        updated_at=store.utc_now_iso(),
    )


def create_project(title: str, description: str = "") -> ZaynProject:
    project = store.create_project(title, description)
    ensure_project_workspace(project)
    return project


def update_project(project_id: str, **changes) -> ZaynProject | None:
    project = store.get_project(project_id)
    if not project:
        return None
    updated = store.update_project(project, **changes)
    ensure_project_workspace(updated)
    update_project_note(updated)
    return updated


def link_document(project_id: str, document_id: str) -> ZaynProject | None:
    project = store.get_project(project_id)
    entry = document_store.get_manifest_entry(document_id)
    if not project or not entry:
        return None
    summary = source_summary_from_document(entry)
    summary.project_source_path = project_source_note_relative(project, summary)
    updated = store.add_source(project, summary)
    ensure_project_workspace(updated)
    update_project_sources(updated)
    return updated


def unlink_document(project_id: str, document_id: str) -> ZaynProject | None:
    project = store.get_project(project_id)
    if not project:
        return None
    updated = store.remove_source(project, document_id)
    update_project_sources(updated)
    return updated


def unlink_document_from_all_projects(document_id: str) -> None:
    for project in store.unlink_document_from_all_projects(document_id):
        update_project_sources(project)


def update_active_question(project_id: str, active_question: str) -> ZaynProject | None:
    project = store.get_project(project_id)
    if not project:
        return None
    updated = store.update_project(project, active_question=active_question.strip())
    ensure_project_workspace(updated)
    update_project_active_question(updated)
    return updated


def update_source_role(project_id: str, document_id: str, source_role: str) -> ZaynProject | None:
    project = store.get_project(project_id)
    if not project:
        return None
    source_summaries = []
    found = False
    for summary in project.source_summaries:
        data = summary.model_dump()
        if summary.document_id == document_id:
            data["source_role"] = source_role
            data["updated_at"] = store.utc_now_iso()
            found = True
        source_summaries.append(ProjectSourceSummary.model_validate(data))
    if not found:
        return None
    updated = store.update_project(
        project,
        source_summaries=source_summaries,
        source_intake_summaries=source_summaries,
    )
    ensure_project_workspace(updated)
    update_project_source_role(updated, document_id)
    return updated


def save_instructions(project_id: str, *, instructions: str, purpose_raw: str, mode: str) -> ZaynProject | None:
    project = store.get_project(project_id)
    if not project:
        return None
    updated = store.update_project(
        project,
        instructions=instructions,
        purpose_raw=purpose_raw,
        instructions_mode=mode,
    )
    update_project_note(updated)
    update_project_instructions(updated)
    ensure_project_workspace(updated)
    return updated
