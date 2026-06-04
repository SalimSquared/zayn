"""Project map preview/apply helpers."""

from __future__ import annotations

from engine.projects import memory_store, store
from engine.projects.models import ZaynProject
from engine.projects.obsidian_project_writer import apply_project_map


def _section(title: str, lines: list[str] | str) -> list[str]:
    body = lines if isinstance(lines, list) else [lines]
    return [f"## {title}", "", *(body or ["Not developed yet."]), ""]


def _memory(project_id: str, *types: str) -> list[str]:
    items = [
        item for item in memory_store.list_memory(project_id)
        if item.type in types and item.status != "archived"
    ]
    if not items:
        return ["Not developed yet."]
    return [f"- {item.content}" for item in sorted(items, key=lambda item: item.created_at)]


def build_project_map_markdown(project: ZaynProject, *, focus: str = "") -> str:
    source_lines = []
    for source in project.source_summaries:
        meta = []
        if source.source_role:
            meta.append(f"role: {source.source_role}")
        if source.page_count:
            meta.append(f"{source.page_count} pages")
        source_lines.append(
            f"- [[{source.title}]]" + (f" — {', '.join(meta)}" if meta else "")
        )
        if source.short_description:
            source_lines.append(f"  - {source.short_description[:240]}")
    if not source_lines:
        source_lines = ["No sources have been linked yet."]

    term_lines: list[str] = []
    seen: set[str] = set()
    for source in project.source_summaries:
        for term in source.key_terms:
            key = term.lower()
            if key in seen:
                continue
            seen.add(key)
            term_lines.append(f"- {term}")
    if not term_lines:
        term_lines = _memory(project.project_id, "term_to_track", "concept_to_track")

    active_question = project.active_question.strip() or "Not set yet."
    purpose = project.purpose_raw.strip() or project.description.strip() or "Not defined yet."
    focus_line = focus.strip()

    lines: list[str] = [
        f"# Project Map - {project.title}",
        "",
        "Project: [[Project]]",
        "",
        "This map is a project structure aid. It summarizes project state and memory, but source notes and parsed source excerpts remain the evidence.",
        "",
    ]
    lines.extend(_section("Central Problem", [focus_line or active_question or purpose]))
    lines.extend(_section("Emerging Answer", _memory(project.project_id, "current_understanding", "project_brief")))
    lines.extend(_section("Source Clusters", source_lines))
    lines.extend(_section("Key Terms", term_lines))
    lines.extend(_section("Key Concepts", _memory(project.project_id, "concept_to_track")))
    lines.extend(_section("Key Claims", _memory(project.project_id, "claim")))
    lines.extend(_section("Open Questions", _memory(project.project_id, "open_question")))
    lines.extend(_section("Tensions / Contradictions", _memory(project.project_id, "caution", "distinction")))
    lines.extend(_section("Syntheses", ["No project synthesis notes have been created yet."]))
    lines.extend(_section("Outputs", _memory(project.project_id, "output_goal", "todo")))
    return "\n".join(lines).rstrip() + "\n"


def preview_project_map(project_id: str, *, focus: str = "") -> tuple[str, list[str]]:
    project = store.get_project(project_id)
    if not project:
        raise ValueError(f"Project not found: {project_id}")
    warnings: list[str] = []
    if not project.source_summaries:
        warnings.append("No project sources are linked yet, so the map is mostly a scaffold.")
    if not memory_store.list_memory(project_id):
        warnings.append("No accepted project memory exists yet; the map uses purpose and source intake only.")
    return build_project_map_markdown(project, focus=focus), warnings


def apply_project_map_markdown(project_id: str, markdown: str) -> str | None:
    project = store.get_project(project_id)
    if not project:
        raise ValueError(f"Project not found: {project_id}")
    return apply_project_map(project, markdown)
