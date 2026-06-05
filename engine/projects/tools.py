"""Project research tools.

These helpers produce preview markdown from project context. They do not call
external providers and do not write files unless an explicit apply endpoint is
used.
"""

from __future__ import annotations

import re
from pathlib import Path

from engine.knowledge_weaving.obsidian_writer import append_link_to_managed_section
from engine.knowledge_weaving.validation import absolute_destination, is_safe_relative_path
from engine.projects import memory_store, research_service, store
from engine.projects.context_engine import build_project_context_bundle
from engine.projects.models import (
    ProjectSynthesisApplyResponse,
    ProjectSynthesisPreviewResponse,
    ProjectToolRequest,
    ProjectToolResponse,
    ZaynProject,
)
from engine.storage.obsidian_workspace import safe_filename


def _source_subset(project: ZaynProject, source_ids: list[str]) -> list:
    if source_ids:
        selected = [source for source in project.source_summaries if source.document_id in set(source_ids)]
        if selected:
            return selected
    return project.source_summaries


def _project_link(project: ZaynProject) -> str:
    return "[[Project]]"


def _source_link(source) -> str:
    if source.project_source_path:
        return f"[[{Path(source.project_source_path).stem}]]"
    return f"[[{source.title}]]"


def _source_context_lines(sources: list) -> list[str]:
    lines: list[str] = []
    for source in sources:
        lines.append(f"### {_source_link(source)}")
        lines.append("")
        lines.append(f"- Role: {source.source_role or 'unclassified'}")
        if source.page_count:
            lines.append(f"- Pages: {source.page_count}")
        if source.short_description:
            lines.append(f"- Intake: {source.short_description}")
        if source.key_terms:
            lines.append(f"- Key terms: {', '.join(source.key_terms)}")
        lines.append("")
    return lines


def compare_sources(project_id: str, payload: ProjectToolRequest) -> ProjectToolResponse:
    project = store.get_project(project_id)
    if not project:
        raise ValueError(f"Project not found: {project_id}")
    sources = _source_subset(project, payload.source_ids)
    question = payload.question or payload.user_goal or project.active_question or "Compare these project sources."
    bundle = build_project_context_bundle(project_id=project_id, user_message=question)
    warnings = []
    if len(sources) < 2:
        warnings.append("This comparison is weak because fewer than two sources are selected.")
    shared_terms = sorted(set.intersection(*(set(s.key_terms) for s in sources if s.key_terms)) if len(sources) >= 2 else set())
    lines = [
        f"# Compare Sources - {project.title}",
        "",
        f"Project: {_project_link(project)}",
        f"Lens: {question}",
        "",
        "## Sources Compared",
        *[f"- {_source_link(source)} ({source.source_role or 'unclassified'})" for source in sources],
        "",
        "## Agreements",
    ]
    if shared_terms:
        lines.append(f"- The selected source intake overlaps around: {', '.join(shared_terms[:12])}.")
    else:
        lines.append("- No strong agreement can be stated from intake alone. Use parsed source evidence to confirm.")
    lines.extend([
        "",
        "## Differences",
        *(_source_context_lines(sources) or ["No source summaries are available."]),
        "## Possible Tensions",
        "- Treat this as a comparison prompt, not a verified contradiction list.",
        "- Any tension below needs confirmation from the source text.",
        "",
        "## Supporting Context",
    ])
    for item in bundle.source_segments[:8]:
        lines.extend([f"### {item.title}", item.excerpt, ""])
    if not bundle.source_segments:
        lines.append("No parsed source segments were available for this comparison.")
    research = research_service.compare_sources(
        project_id,
        question,
        source_ids=payload.source_ids,
    )
    return ProjectToolResponse(
        status="ok",
        project_id=project_id,
        title="Compare Sources",
        markdown="\n".join(lines).rstrip() + "\n",
        trace={**bundle.trace, "warnings": warnings},
        research=research,
    )


def find_tensions(project_id: str, payload: ProjectToolRequest) -> ProjectToolResponse:
    project = store.get_project(project_id)
    if not project:
        raise ValueError(f"Project not found: {project_id}")
    question = payload.question or payload.user_goal or project.active_question or "Find possible tensions in this project."
    bundle = build_project_context_bundle(project_id=project_id, user_message=question)
    caution_items = [item for item in memory_store.list_memory(project_id) if item.type in {"caution", "distinction", "open_question"}]
    lines = [
        f"# Possible Tensions - {project.title}",
        "",
        f"Project: {_project_link(project)}",
        f"Lens: {question}",
        "",
        "## Important Caution",
        "This tool does not assert contradictions. It lists possible tensions that need verification against the sources.",
        "",
        "## Possible Tensions / Uncertainties",
    ]
    if caution_items:
        lines.extend(f"- {item.content}" for item in caution_items[:12])
    else:
        lines.append("- No accepted project memory currently marks a tension or caution.")
    lines.extend([
        "",
        "## Evidence To Check",
    ])
    if bundle.source_segments:
        for item in bundle.source_segments[:10]:
            lines.extend([f"### {item.title}", item.excerpt, ""])
    else:
        lines.append("No parsed source segments matched this question yet.")
    lines.extend([
        "",
        "## Open Questions To Save",
        "- What source evidence would confirm or disconfirm this possible tension?",
        "- Which project source should be read next to clarify it?",
    ])
    return ProjectToolResponse(
        status="ok",
        project_id=project_id,
        title="Find Tensions",
        markdown="\n".join(lines).rstrip() + "\n",
        trace=bundle.trace,
        research=research_service.find_tensions(project_id, question),
    )


def find_relevant_sources(project_id: str, payload: ProjectToolRequest) -> ProjectToolResponse:
    project = store.get_project(project_id)
    if not project:
        raise ValueError(f"Project not found: {project_id}")
    query = payload.question or payload.term or payload.user_goal or project.active_question or "Find relevant project sources."
    research = research_service.find_relevant_sources(project_id, query)
    refs = research.get("sources", [])
    lines = [
        f"# Relevant Sources - {project.title}",
        "",
        f"Query: {query}",
        "",
        "## Best Local Matches",
    ]
    if refs:
        for ref in refs[:8]:
            location = f" ({ref.get('location')})" if ref.get("location") else ""
            lines.extend([
                f"### {ref.get('source_title') or 'Untitled source'}{location}",
                ref.get("snippet") or "No snippet available.",
                "",
            ])
    else:
        lines.append("No local project source matched this query yet.")
    lines.extend([
        "## Coverage",
        research.get("coverage_note") or "Local project search only.",
        "",
        "## Next Actions",
        *[f"- {item}" for item in research.get("next_actions", [])],
    ])
    return ProjectToolResponse(
        status="ok",
        project_id=project_id,
        title="Find Relevant Sources",
        markdown="\n".join(lines).rstrip() + "\n",
        trace={"project_id": project_id, "project_title": project.title, "query": query, "local_only": True},
        research=research,
    )


def _synthesis_title(project: ZaynProject, payload: ProjectToolRequest) -> str:
    raw = payload.title_hint or payload.user_goal or payload.question or project.active_question or f"Synthesis for {project.title}"
    raw = re.sub(r"\s+", " ", raw).strip()
    return raw[:90] or f"Synthesis for {project.title}"


def synthesis_destination(project: ZaynProject, title: str) -> str:
    return f"{project.vault_path}/Syntheses/{safe_filename(title, 'Project Synthesis')}.md"


def preview_synthesis(project_id: str, payload: ProjectToolRequest) -> ProjectSynthesisPreviewResponse:
    project = store.get_project(project_id)
    if not project:
        raise ValueError(f"Project not found: {project_id}")
    sources = _source_subset(project, payload.source_ids)
    title = _synthesis_title(project, payload)
    destination = synthesis_destination(project, title)
    goal = payload.user_goal or payload.question or project.active_question or "Build a source-grounded project synthesis."
    bundle = build_project_context_bundle(project_id=project_id, user_message=goal)
    distinction_lines = [
        f"- {item.content}"
        for item in memory_store.list_memory(project_id)
        if item.type == "distinction"
    ][:8] or ["- No accepted distinctions yet."]
    tension_lines = [
        f"- {item.content}"
        for item in memory_store.list_memory(project_id)
        if item.type in {"caution", "open_question"}
    ][:8] or ["- No accepted tensions or open questions yet."]
    lines = [
        f"# {title}",
        "",
        "---",
        "type: project_synthesis",
        f"project: {project.title}",
        f"project_id: {project.project_id}",
        "created_by: Zayn",
        "status: developing",
        "---",
        "",
        f"Project: {_project_link(project)}",
        "Sources:",
        *[f"- {_source_link(source)}" for source in sources],
        "",
        "## Central Claim",
        "",
        "This synthesis needs user review. Zayn has prepared a structure from available project context without inventing source evidence.",
        "",
        "## Source Evidence",
        "",
        *_source_context_lines(sources),
        "## Synthesis",
        "",
        goal,
        "",
        "## Important Distinctions",
        "",
        *distinction_lines,
        "",
        "## Tensions / Uncertainties",
        "",
        *tension_lines,
        "",
        "## Related Knowledge",
        "",
    ]
    if bundle.knowledge_notes:
        lines.extend(f"- [[{item.title}]]" for item in bundle.knowledge_notes[:10])
    else:
        lines.append("- No related 02 Knowledge notes were retrieved.")
    lines.extend(["", "## Open Questions", "", "- What source evidence should be checked next?"])
    warnings = []
    if not sources:
        warnings.append("No project sources are linked yet.")
    source_refs = research_service.source_refs_from_bundle(bundle, limit=8)
    markdown = "\n".join(lines).rstrip() + "\n"
    return ProjectSynthesisPreviewResponse(
        status="ok",
        project_id=project_id,
        title=title,
        destination_path=destination,
        markdown=markdown,
        sources_used=sources,
        warnings=warnings,
        confidence="medium" if sources else "low",
        proposed_updates={
            "project_md": f"- [[{title}]]",
            "project_map": f"- [[{title}]]",
        },
        source_refs=source_refs,
        body_preview=markdown[:900],
        requires_apply=True,
    )


def apply_synthesis(project_id: str, payload) -> ProjectSynthesisApplyResponse:
    project = store.get_project(project_id)
    if not project:
        raise ValueError(f"Project not found: {project_id}")
    if not is_safe_relative_path(payload.destination_path) or not payload.destination_path.startswith(f"{project.vault_path}/Syntheses/"):
        raise ValueError("Destination path is not a safe project synthesis path.")
    out = absolute_destination(payload.destination_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    already_exists = out.exists()
    if not already_exists:
        out.write_text(payload.markdown.rstrip() + "\n", encoding="utf-8")
    updated: list[str] = []
    try:
        project_note = absolute_destination(project.project_note_path)
        if append_link_to_managed_section(project_note, "Syntheses", f"- [[{out.stem}]]"):
            updated.append(str(project_note))
    except Exception:
        pass
    try:
        map_path = absolute_destination(project.project_map_path)
        if map_path.exists() and append_link_to_managed_section(map_path, "Syntheses", f"- [[{out.stem}]]"):
            updated.append(str(map_path))
    except Exception:
        pass
    return ProjectSynthesisApplyResponse(
        status="ok",
        project_id=project_id,
        created_file=str(out),
        updated_files=updated,
        already_exists=already_exists,
    )
