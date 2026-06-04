"""Project context-pack storage.

Context packs are local routing summaries, not source evidence and not
Obsidian notes. They live under App Support beside project memory.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from engine.projects import memory_store, store
from engine.projects.obsidian_project_writer import vault_root


def _read_project_file(relative_path: str, limit: int = 3000) -> str:
    root = vault_root()
    if not root or not relative_path:
        return ""
    path = (root / relative_path).resolve()
    if root.resolve() not in [path, *path.parents] or not path.exists() or not path.is_file():
        return ""
    try:
        text = path.read_text(encoding="utf-8", errors="ignore").strip()
    except OSError:
        return ""
    return text[:limit]


def context_pack_path(project_id: str) -> Path:
    return memory_store.project_runtime_dir(project_id) / "context_pack.json"


def _project_map_excerpt(project) -> str:
    if not project.project_map_path:
        return ""
    return _read_project_file(project.project_map_path, 3000)


def build_context_pack(project_id: str) -> dict[str, Any]:
    project = store.get_project(project_id)
    if not project:
        raise ValueError(f"Project not found: {project_id}")

    memory = memory_store.list_memory(project_id)
    key_terms: list[str] = []
    seen_terms: set[str] = set()
    for source in project.source_summaries:
        for term in source.key_terms:
            key = term.lower()
            if key in seen_terms:
                continue
            seen_terms.add(key)
            key_terms.append(term)
    for item in memory:
        if item.type in {"term_to_track", "concept_to_track"} and item.content not in key_terms:
            key_terms.append(item.content)

    pack = {
        "project_id": project.project_id,
        "title": project.title,
        "purpose": project.purpose_raw or project.description,
        "active_question": project.active_question,
        "source_summaries": [source.model_dump() for source in project.source_summaries],
        "source_roles": {source.document_id: source.source_role for source in project.source_summaries},
        "accepted_memory": [item.model_dump() for item in memory],
        "key_terms": key_terms[:80],
        "key_concepts": [item.content for item in memory if item.type == "concept_to_track"][:80],
        "project_map_summary": _project_map_excerpt(project),
        "open_questions": [item.content for item in memory if item.type == "open_question"],
        "updated_at": store.utc_now_iso(),
        "source_updated_at": project.updated_at,
    }
    path = context_pack_path(project_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(pack, ensure_ascii=False, indent=2), encoding="utf-8")
    return pack


def load_context_pack(project_id: str) -> dict[str, Any] | None:
    path = context_pack_path(project_id)
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None


def context_pack_state(project_id: str) -> tuple[dict[str, Any] | None, str]:
    project = store.get_project(project_id)
    if not project:
        raise ValueError(f"Project not found: {project_id}")
    pack = load_context_pack(project_id)
    if not pack:
        return None, "missing"
    if str(pack.get("source_updated_at") or "") != project.updated_at:
        return pack, "stale"
    return pack, "current"
