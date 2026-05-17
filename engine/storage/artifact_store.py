"""Document-scoped artifact storage for Zayn conversation outputs.

Artifacts are durable Markdown outputs created from work with a document:
notes, summaries, drill sets, lectures, claim maps, and similar study objects.
They live under the canonical App Support data dir:

    data/artifacts/{document_id}/artifacts.json
    data/artifacts/{document_id}/{artifact_id}.md
"""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from engine.paths import DATA_DIR

ARTIFACTS_DIR = DATA_DIR / "artifacts"

ARTIFACT_TYPES = {
    "note",
    "summary",
    "drill_set",
    "flashcards",
    "driving_lecture",
    "claim_map",
    "concept_map",
    "miss_list",
    "study_guide",
    "other",
}

LEGACY_TYPE_MAP = {
    "review_questions": "drill_set",
    "key_terms": "study_guide",
    "checklist": "study_guide",
}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def safe_storage_id(value: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]", "_", value)


def safe_filename(value: str, fallback: str = "Untitled") -> str:
    safe = re.sub(r'[<>:"/\\|?*\x00-\x1f]', " ", value)
    safe = re.sub(r"\s+", " ", safe).strip().strip(".")
    return (safe or fallback)[:90]


def normalize_artifact_type(artifact_type: str | None) -> str:
    raw = (artifact_type or "other").strip().lower()
    raw = LEGACY_TYPE_MAP.get(raw, raw)
    return raw if raw in ARTIFACT_TYPES else "other"


def _artifact_id() -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"art_{stamp}_{uuid.uuid4().hex[:6]}"


def document_dir(document_id: str) -> Path:
    return ARTIFACTS_DIR / safe_storage_id(document_id)


def index_path(document_id: str) -> Path:
    return document_dir(document_id) / "artifacts.json"


def artifact_markdown_path(document_id: str, artifact_id: str) -> Path:
    return document_dir(document_id) / f"{safe_storage_id(artifact_id)}.md"


def _read_json(path: Path, fallback: Any) -> Any:
    if not path.exists():
        return fallback
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return fallback


def _write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def _read_index(document_id: str) -> list[dict[str, Any]]:
    data = _read_json(index_path(document_id), [])
    return data if isinstance(data, list) else []


def _write_index(document_id: str, artifacts: list[dict[str, Any]]) -> None:
    artifacts.sort(key=lambda item: item.get("updated_at", ""), reverse=True)
    _write_json(index_path(document_id), artifacts)


def _metadata(artifact: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": artifact["id"],
        "document_id": artifact["document_id"],
        "conversation_id": artifact.get("conversation_id"),
        "type": artifact.get("type", "other"),
        "artifact_type": artifact.get("type", "other"),
        "title": artifact.get("title") or "Untitled",
        "content": artifact.get("content_markdown", ""),
        "content_markdown": artifact.get("content_markdown", ""),
        "source_message_ids": artifact.get("source_message_ids") or [],
        "created_at": artifact.get("created_at"),
        "updated_at": artifact.get("updated_at"),
        "metadata": artifact.get("metadata") or {},
        "obsidian_path": artifact.get("obsidian_path"),
    }


def title_from_content(content: str, fallback: str = "Untitled") -> str:
    for line in content.splitlines():
        stripped = line.strip().lstrip("#").strip()
        if stripped:
            return stripped[:60]
    return fallback


def list_artifacts(
    document_id: str,
    *,
    conversation_id: str | None = None,
    artifact_type: str | None = None,
) -> list[dict[str, Any]]:
    artifacts = _read_index(document_id)
    if conversation_id:
        artifacts = [a for a in artifacts if a.get("conversation_id") == conversation_id]
    if artifact_type:
        normalized = normalize_artifact_type(artifact_type)
        artifacts = [a for a in artifacts if a.get("type") == normalized]
    return artifacts


def get_artifact(document_id: str, artifact_id: str) -> dict[str, Any] | None:
    artifact = _read_json(artifact_markdown_path(document_id, artifact_id).with_suffix(".json"), None)
    if isinstance(artifact, dict) and artifact.get("document_id") == document_id:
        return artifact
    for item in _read_index(document_id):
        if item.get("id") == artifact_id:
            return item
    return None


def save_artifact(artifact: dict[str, Any]) -> dict[str, Any]:
    document_id = artifact["document_id"]
    artifact["type"] = normalize_artifact_type(artifact.get("type") or artifact.get("artifact_type"))
    artifact["artifact_type"] = artifact["type"]
    artifact.setdefault("metadata", {})
    artifact.setdefault("source_message_ids", [])
    artifact["updated_at"] = artifact.get("updated_at") or utc_now_iso()
    document_dir(document_id).mkdir(parents=True, exist_ok=True)
    _write_json(artifact_markdown_path(document_id, artifact["id"]).with_suffix(".json"), artifact)
    artifact_markdown_path(document_id, artifact["id"]).write_text(
        artifact.get("content_markdown", ""),
        encoding="utf-8",
    )
    artifacts = [item for item in _read_index(document_id) if item.get("id") != artifact["id"]]
    artifacts.append(_metadata(artifact))
    _write_index(document_id, artifacts)
    return artifact


def create_artifact(
    *,
    document_id: str,
    conversation_id: str | None = None,
    artifact_type: str = "other",
    title: str | None = None,
    content_markdown: str,
    source_message_ids: list[str] | None = None,
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    now = utc_now_iso()
    normalized = normalize_artifact_type(artifact_type)
    artifact = {
        "id": _artifact_id(),
        "document_id": document_id,
        "conversation_id": conversation_id,
        "type": normalized,
        "artifact_type": normalized,
        "title": (title or title_from_content(content_markdown, normalized.replace("_", " ").title())).strip(),
        "content_markdown": content_markdown,
        "content": content_markdown,
        "source_message_ids": source_message_ids or [],
        "created_at": now,
        "updated_at": now,
        "metadata": metadata or {},
        "obsidian_path": None,
    }
    return save_artifact(artifact)


def update_artifact(
    document_id: str,
    artifact_id: str,
    *,
    title: str | None = None,
    content_markdown: str | None = None,
    metadata: dict[str, Any] | None = None,
    obsidian_path: str | None = None,
) -> dict[str, Any] | None:
    artifact = get_artifact(document_id, artifact_id)
    if not artifact:
        return None
    if title is not None:
        artifact["title"] = title.strip() or "Untitled"
    if content_markdown is not None:
        artifact["content_markdown"] = content_markdown
        artifact["content"] = content_markdown
    if metadata is not None:
        artifact["metadata"] = metadata
    if obsidian_path is not None:
        artifact["obsidian_path"] = obsidian_path
    artifact["updated_at"] = utc_now_iso()
    return save_artifact(artifact)


def delete_artifact(document_id: str, artifact_id: str) -> bool:
    existed = False
    for path in [
        artifact_markdown_path(document_id, artifact_id),
        artifact_markdown_path(document_id, artifact_id).with_suffix(".json"),
    ]:
        if path.exists():
            path.unlink()
            existed = True
    artifacts = _read_index(document_id)
    next_artifacts = [item for item in artifacts if item.get("id") != artifact_id]
    _write_index(document_id, next_artifacts)
    return existed or len(next_artifacts) != len(artifacts)


def artifact_markdown(artifact: dict[str, Any]) -> str:
    title = artifact.get("title") or "Untitled"
    source_ids = artifact.get("source_message_ids") or []
    lines = [
        "---",
        "type: zayn-artifact",
        f"artifact_type: {artifact.get('type') or artifact.get('artifact_type') or 'other'}",
        f"document_id: {artifact.get('document_id', '')}",
        f"conversation_id: {artifact.get('conversation_id') or ''}",
        f"artifact_id: {artifact.get('id', '')}",
        f'title: "{title}"',
        f"created_at: {artifact.get('created_at', '')}",
        f"updated_at: {artifact.get('updated_at', '')}",
        f"learning_profile: {(artifact.get('metadata') or {}).get('learning_profile', '')}",
        "source_message_ids:",
    ]
    lines.extend([f"  - {source_id}" for source_id in source_ids] or ["  -"])
    lines.extend(["---", "", f"# {title}", "", artifact.get("content_markdown") or artifact.get("content") or ""])
    return "\n".join(lines).rstrip() + "\n"
