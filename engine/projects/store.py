from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from engine.paths import DATA_DIR
from engine.projects.models import ProjectSourceSummary, ZaynProject
from engine.storage.obsidian_workspace import safe_filename


PROJECTS_DIR = DATA_DIR / "projects"
PROJECTS_PATH = PROJECTS_DIR / "projects.json"
RESERVED_TITLES = {
    ".",
    "..",
    "con",
    "prn",
    "aux",
    "nul",
    "com1",
    "com2",
    "com3",
    "lpt1",
    "lpt2",
    "lpt3",
    "project",
    "sources",
    "instructions",
    "working memory",
}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def project_id() -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"project_{stamp}_{uuid.uuid4().hex[:6]}"


def slugify(title: str) -> str:
    value = re.sub(r"[^A-Za-z0-9]+", "-", title.lower()).strip("-")
    return value[:80] or "project"


def normalize_project_title(raw_title: str) -> str:
    title = re.sub(r"\s+", " ", raw_title or "").strip()
    title = title.replace("/", " ").replace("\\", " ")
    title = re.sub(r'[<>:"|?*\x00-\x1f]', " ", title)
    title = re.sub(r"\s+", " ", title).strip().strip(".")
    if not title or title.lower() in RESERVED_TITLES:
        title = "Untitled Project"
    return title[:120]


def unique_project_title(raw_title: str, existing: list["ZaynProject"] | None = None) -> str:
    base = normalize_project_title(raw_title)
    existing_titles = {project.title.lower() for project in (existing or list_projects(True))}
    if base.lower() not in existing_titles:
        return base
    index = 2
    while True:
        candidate = f"{base} {index}"
        if candidate.lower() not in existing_titles:
            return candidate
        index += 1


def project_workspace_paths(title: str) -> dict[str, str]:
    folder = safe_filename(normalize_project_title(title), "Project")
    base = f"03 Projects/{folder}"
    return {
        "vault_path": base,
        "project_note_path": f"{base}/Project.md",
        "instructions_path": f"{base}/Instructions.md",
        "sources_index_path": f"{base}/Sources.md",
        "working_memory_path": f"{base}/Working Memory.md",
        "project_map_path": f"{base}/Project Map.md",
        "context_pack_path": f"{base}/Context Pack.md",
    }


def _read() -> dict[str, Any]:
    if not PROJECTS_PATH.exists():
        return {"projects": []}
    try:
        data = json.loads(PROJECTS_PATH.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("projects"), list):
            return data
    except (json.JSONDecodeError, UnicodeDecodeError):
        pass
    return {"projects": []}


def _write(data: dict[str, Any]) -> None:
    PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    tmp = PROJECTS_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(PROJECTS_PATH)


def _normalize_project_payload(payload: dict[str, Any]) -> dict[str, Any]:
    data = dict(payload)
    paths = project_workspace_paths(str(data.get("title") or "Untitled Project"))
    for key, value in paths.items():
        if not data.get(key):
            data[key] = value
    data.setdefault("active_question", "")
    return data


def list_projects(include_archived: bool = False) -> list[ZaynProject]:
    projects = [ZaynProject.model_validate(_normalize_project_payload(item)) for item in _read().get("projects", [])]
    if include_archived:
        return sorted(projects, key=lambda item: item.updated_at, reverse=True)
    return sorted(
        [item for item in projects if item.status != "archived"],
        key=lambda item: item.updated_at,
        reverse=True,
    )


def get_project(pid: str) -> ZaynProject | None:
    for project in list_projects(include_archived=True):
        if project.project_id == pid:
            return project
    return None


def save_project(project: ZaynProject) -> ZaynProject:
    data = _read()
    items = data.get("projects", [])
    payload = project.model_dump()
    replaced = False
    for index, item in enumerate(items):
        if item.get("project_id") == project.project_id:
            items[index] = payload
            replaced = True
            break
    if not replaced:
        items.append(payload)
    data["projects"] = items
    _write(data)
    return project


def create_project(title: str, description: str = "") -> ZaynProject:
    now = utc_now_iso()
    normalized_title = unique_project_title(title)
    paths = project_workspace_paths(normalized_title)
    project = ZaynProject(
        project_id=project_id(),
        title=normalized_title,
        slug=slugify(normalized_title),
        description=description.strip(),
        created_at=now,
        updated_at=now,
        **paths,
    )
    return save_project(project)


def update_project(project: ZaynProject, **changes: Any) -> ZaynProject:
    data = project.model_dump()
    for key, value in changes.items():
        if value is not None and key in data:
            data[key] = value
    if changes.get("title"):
        existing = [item for item in list_projects(True) if item.project_id != project.project_id]
        data["title"] = unique_project_title(data["title"], existing)
        data["slug"] = slugify(data["title"])
        data.update(project_workspace_paths(data["title"]))
    data["updated_at"] = utc_now_iso()
    return save_project(ZaynProject.model_validate(data))


def add_source(project: ZaynProject, summary: ProjectSourceSummary) -> ZaynProject:
    summaries = [item for item in project.source_summaries if item.document_id != summary.document_id]
    source_ids = [item for item in project.source_ids if item != summary.document_id]
    summaries.append(summary)
    source_ids.append(summary.document_id)
    return update_project(
        project,
        source_ids=source_ids,
        source_summaries=summaries,
        source_intake_summaries=summaries,
    )


def remove_source(project: ZaynProject, document_id: str) -> ZaynProject:
    return update_project(
        project,
        source_ids=[item for item in project.source_ids if item != document_id],
        source_summaries=[
            item for item in project.source_summaries if item.document_id != document_id
        ],
        source_intake_summaries=[
            item for item in project.source_intake_summaries if item.document_id != document_id
        ],
    )


def unlink_document_from_all_projects(document_id: str) -> list[ZaynProject]:
    changed: list[ZaynProject] = []
    for project in list_projects(include_archived=True):
        if document_id in project.source_ids:
            changed.append(remove_source(project, document_id))
    return changed
