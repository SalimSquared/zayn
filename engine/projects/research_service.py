"""Source-grounded project research helpers.

These helpers read only existing local project/document material. They return
compact structured evidence for UI cards and never write to Obsidian, Project
Memory, or project files.
"""

from __future__ import annotations

import re
from typing import Any

from engine.projects import memory_store, store
from engine.projects.context_engine import ProjectContextBundle, ProjectContextItem, build_project_context_bundle
from engine.projects.models import ProjectSourceSummary


MAX_SNIPPET_CHARS = 360


def _compact(text: str, limit: int = MAX_SNIPPET_CHARS) -> str:
    value = re.sub(r"\s+", " ", text or "").strip()
    if len(value) <= limit:
        return value
    return value[:limit].rstrip() + "..."


def _source_ref_from_segment(item: ProjectContextItem, rank: int) -> dict[str, Any]:
    page_match = re.search(r", p\. (\d+)", item.title)
    return {
        "source_id": item.document_id or "",
        "source_title": item.title.split(", p.")[0],
        "role": "",
        "document_id": item.document_id or None,
        "segment_id": None,
        "location": f"p. {page_match.group(1)}" if page_match else item.kind,
        "snippet": _compact(item.excerpt),
        "relevance_score": item.score,
        "rank": rank,
        "note": "Parsed source segment",
    }


def _source_ref_from_summary(source: ProjectSourceSummary, rank: int, note: str = "Project source") -> dict[str, Any]:
    snippet_parts = [
        source.short_description,
        f"Key terms: {', '.join(source.key_terms[:8])}" if source.key_terms else "",
        source.rough_topic,
    ]
    return {
        "source_id": source.document_id,
        "source_title": source.title,
        "role": source.source_role or "unclassified",
        "document_id": source.document_id,
        "segment_id": None,
        "location": source.source_note_path or source.project_source_path or "",
        "snippet": _compact(" ".join(part for part in snippet_parts if part)),
        "relevance_score": max(1, len(source.key_terms)),
        "rank": rank,
        "note": note,
    }


def _source_ref_from_note(item: ProjectContextItem, rank: int) -> dict[str, Any]:
    return {
        "source_id": "",
        "source_title": item.title,
        "role": item.kind,
        "document_id": item.document_id or None,
        "segment_id": None,
        "location": item.path,
        "snippet": _compact(item.excerpt),
        "relevance_score": item.score,
        "rank": rank,
        "note": item.kind.replace("_", " "),
    }


def source_refs_from_bundle(bundle: ProjectContextBundle, limit: int = 8) -> list[dict[str, Any]]:
    refs: list[dict[str, Any]] = []
    for item in bundle.source_segments:
        refs.append(_source_ref_from_segment(item, len(refs) + 1))
        if len(refs) >= limit:
            return refs
    for item in bundle.project_notes:
        refs.append(_source_ref_from_note(item, len(refs) + 1))
        if len(refs) >= limit:
            return refs
    for source in bundle.source_summaries:
        refs.append(_source_ref_from_summary(source, len(refs) + 1))
        if len(refs) >= limit:
            return refs
    return refs


def _shared_key_terms(sources: list[ProjectSourceSummary]) -> list[str]:
    term_sets = [set(term.lower() for term in source.key_terms) for source in sources if source.key_terms]
    if len(term_sets) < 2:
        return []
    shared = set.intersection(*term_sets)
    return sorted(shared)[:12]


def _coverage_note(bundle: ProjectContextBundle, topic: str = "") -> str:
    if not bundle.source_summaries:
        return "No project sources are linked yet."
    if not bundle.source_segments:
        return "Coverage is limited because no parsed source segments matched the request."
    if topic and len(bundle.source_segments) < 2:
        return "Coverage is narrow; review the snippets before treating this as a project-wide conclusion."
    return "Grounded in local project sources, source notes, and retrieved snippets."


def summarize_project(project_id: str, topic: str = "", limit: int = 8) -> dict[str, Any]:
    bundle = build_project_context_bundle(
        project_id=project_id,
        user_message=topic or "summarize project state",
    )
    project = bundle.project
    memory = bundle.accepted_memory[:8]
    refs = source_refs_from_bundle(bundle, limit=limit)
    key_points = [
        f"Active question: {project.active_question or 'not set yet.'}",
        f"{len(project.source_summaries)} linked source(s) are available.",
    ]
    key_points.extend(f"[{item.type}] {item.content}" for item in memory[:5])
    gaps: list[str] = []
    if not project.source_summaries:
        gaps.append("Link project sources before asking for source-backed synthesis.")
    if not bundle.source_segments:
        gaps.append("No matching parsed source snippets were retrieved for this request.")
    return {
        "kind": "project_summary",
        "project_id": project_id,
        "project_title": project.title,
        "active_question": project.active_question,
        "source_count": len(project.source_summaries),
        "summary": " ".join(key_points[:2]),
        "key_points": key_points,
        "source_refs": refs,
        "gaps": gaps,
        "coverage_note": _coverage_note(bundle, topic),
        "next_actions": ["Trace a key term", "Compare sources", "Create a synthesis preview"],
    }


def trace_term(project_id: str, term: str, limit: int = 10) -> dict[str, Any]:
    bundle = build_project_context_bundle(project_id=project_id, user_message=term)
    refs = source_refs_from_bundle(bundle, limit=limit)
    patterns: list[str] = []
    if refs:
        titles = sorted({ref["source_title"] for ref in refs if ref.get("source_title")})
        patterns.append(f"Found local matches across {len(titles)} source(s).")
    else:
        patterns.append("No parsed source segment matched the term yet.")
    return {
        "kind": "trace_term",
        "project_id": project_id,
        "term": term,
        "total_hits": len(refs),
        "hits": refs,
        "source_refs": refs,
        "patterns": patterns,
        "gaps": [] if refs else ["Try refreshing project intake or linking more parsed sources."],
        "coverage_note": _coverage_note(bundle, term),
        "next_actions": ["Compare sources using this term", "Create a note preview", "Read the best snippet aloud"],
    }


def find_relevant_sources(project_id: str, query: str, limit: int = 8) -> dict[str, Any]:
    bundle = build_project_context_bundle(project_id=project_id, user_message=query)
    refs = source_refs_from_bundle(bundle, limit=limit)
    why_relevant = [
        f"{ref['source_title']} matched local source text or notes."
        for ref in refs[:5]
    ]
    return {
        "kind": "relevant_sources",
        "project_id": project_id,
        "query": query,
        "sources": refs,
        "best_snippets": refs[:5],
        "why_relevant": why_relevant or ["No strong local source match was found."],
        "coverage_note": _coverage_note(bundle, query),
        "next_actions": ["Trace a term in these sources", "Compare these sources", "Create a synthesis preview"],
    }


def compare_sources(project_id: str, query: str = "", source_ids: list[str] | None = None, limit: int = 10) -> dict[str, Any]:
    project = store.get_project(project_id)
    if not project:
        raise ValueError(f"Project not found: {project_id}")
    selected_ids = set(source_ids or [])
    sources = [source for source in project.source_summaries if not selected_ids or source.document_id in selected_ids]
    bundle = build_project_context_bundle(project_id=project_id, user_message=query or project.active_question or "compare sources")
    refs = source_refs_from_bundle(bundle, limit=limit)
    agreements = []
    shared = _shared_key_terms(sources)
    if shared:
        agreements.append(f"Source intake overlaps around: {', '.join(shared)}.")
    elif len(sources) >= 2:
        agreements.append("The available intake does not show a strong shared vocabulary; use the snippets as evidence checks.")
    differences = [
        f"{source.title}: role {source.source_role or 'unclassified'}; {source.short_description[:180] or 'no intake summary yet.'}"
        for source in sources[:8]
    ]
    tensions = [
        "Any apparent difference here should be treated as a prompt for source review, not a verified contradiction."
    ]
    return {
        "kind": "compare_sources",
        "project_id": project_id,
        "topic": query or project.active_question or "Project comparison",
        "sources_compared": [_source_ref_from_summary(source, index + 1) for index, source in enumerate(sources[:limit])],
        "agreements": agreements,
        "differences": differences,
        "tensions": tensions,
        "source_refs": refs,
        "coverage_note": _coverage_note(bundle, query),
        "next_actions": ["Find tensions", "Trace the strongest term", "Create a synthesis preview"],
    }


def find_tensions(project_id: str, topic: str = "", limit: int = 10) -> dict[str, Any]:
    bundle = build_project_context_bundle(project_id=project_id, user_message=topic or "find possible tensions")
    cautions = [
        item.content
        for item in memory_store.list_memory(project_id)
        if item.type in {"caution", "distinction", "open_question"}
    ]
    refs = source_refs_from_bundle(bundle, limit=limit)
    tensions: list[dict[str, Any]] = []
    for index, content in enumerate(cautions[:5], start=1):
        tensions.append({
            "title": f"Project memory tension {index}",
            "description": content,
            "sources_in_tension": refs[:2],
            "why_it_matters": "This accepted project memory marks a distinction, caution, or open question worth checking against source snippets.",
            "open_question": "Which source passage confirms, complicates, or disconfirms this?",
        })
    if not tensions:
        tensions.append({
            "title": "Evidence gap",
            "description": "No accepted memory currently marks a tension. Review the retrieved snippets for differences before claiming contradiction.",
            "sources_in_tension": refs[:3],
            "why_it_matters": "A source-grounded tension requires evidence from at least two passages or notes.",
            "open_question": "Which two sources should be compared directly?",
        })
    return {
        "kind": "tensions",
        "project_id": project_id,
        "topic": topic or bundle.project.active_question or "Project tensions",
        "tensions": tensions,
        "source_refs": refs,
        "coverage_note": _coverage_note(bundle, topic),
        "next_actions": ["Compare sources", "Trace a key term", "Create a synthesis preview"],
    }
