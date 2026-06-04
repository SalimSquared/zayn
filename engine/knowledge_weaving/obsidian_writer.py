"""Safe Obsidian writes for Knowledge Weaving."""

from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from engine.knowledge_weaving.models import WeaveNotePlan
from engine.knowledge_weaving.validation import absolute_destination
from engine.knowledge_weaving.vault_index import vault_root
from engine.paths import DATA_DIR
from engine.settings.local_settings import get_settings


WEAVING_DIR = DATA_DIR / "knowledge_weaving"
PLANS_DIR = WEAVING_DIR / "plans"
QUEUE_PATH = WEAVING_DIR / "queue.json"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def plan_id() -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"weave_{stamp}_{uuid.uuid4().hex[:8]}"


def save_plan(plan_id_value: str, payload: dict[str, Any]) -> Path:
    PLANS_DIR.mkdir(parents=True, exist_ok=True)
    path = PLANS_DIR / f"{plan_id_value}.json"
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def load_plan(plan_id_value: str) -> dict[str, Any] | None:
    safe = re.sub(r"[^A-Za-z0-9_.-]", "_", plan_id_value)
    path = PLANS_DIR / f"{safe}.json"
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None


def _history_status(payload: dict[str, Any]) -> str:
    raw = str(payload.get("status") or "previewed")
    if raw == "applied":
        return "applied"
    if raw == "queued":
        return "queued"
    if raw in {"discarded", "failed"}:
        return raw
    return "previewed"


def list_plan_history(limit: int = 20) -> list[dict[str, Any]]:
    if not PLANS_DIR.exists():
        return []
    items: list[dict[str, Any]] = []
    for path in sorted(PLANS_DIR.glob("*.json"), key=lambda item: item.stat().st_mtime, reverse=True):
        payload = load_plan(path.stem)
        if not payload:
            continue
        plan = payload.get("plan") or {}
        request = payload.get("request") or {}
        document = payload.get("document") or {}
        destination = plan.get("destination") or {}
        created_files = payload.get("created_files") or []
        source = plan.get("source") or {}
        markdown = str(plan.get("markdown") or "")
        created_at = payload.get("created_at")
        if not created_at:
            created_at = datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat(timespec="seconds")
        items.append({
            "id": path.stem,
            "title": str(plan.get("title") or "Untitled preview"),
            "sourceType": (request.get("selected_context") or {}).get("type") or None,
            "destination": str(destination.get("path") or ""),
            "status": _history_status(payload),
            "createdAt": str(created_at),
            "appliedAt": payload.get("applied_at"),
            "vaultPath": created_files[0] if created_files else None,
            "sourceDocumentTitle": document.get("original_filename") or source.get("document_title"),
            "sourceProjectTitle": None,
            "actionResultId": None,
            "previewExcerpt": markdown[:700],
            "errorMessage": None,
        })
        if len(items) >= limit:
            break
    return items


def update_plan_status(plan_id_value: str, status: str, *, created_files: list[str] | None = None) -> None:
    payload = load_plan(plan_id_value)
    if payload is None:
        return
    payload["status"] = status
    payload["applied_at"] = utc_now_iso()
    if created_files is not None:
        payload["created_files"] = created_files
    save_plan(plan_id_value, payload)


def _read_queue() -> list[dict[str, Any]]:
    if not QUEUE_PATH.exists():
        return []
    try:
        data = json.loads(QUEUE_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (json.JSONDecodeError, UnicodeDecodeError):
        return []


def add_to_queue(plan_id_value: str, plan: WeaveNotePlan, payload: dict[str, Any]) -> dict[str, Any]:
    queue = _read_queue()
    item = {
        "id": f"queue_{uuid.uuid4().hex[:10]}",
        "plan_id": plan_id_value,
        "created_at": utc_now_iso(),
        "status": "pending",
        "source_document": payload.get("document", {}).get("original_filename"),
        "proposed_title": plan.title,
        "note_type": plan.note_type,
        "path": plan.destination.path,
        "summary": plan.note_type_reason,
        "preview_excerpt": plan.markdown[:700],
    }
    queue.insert(0, item)
    WEAVING_DIR.mkdir(parents=True, exist_ok=True)
    QUEUE_PATH.write_text(json.dumps(queue, ensure_ascii=False, indent=2), encoding="utf-8")
    if get_settings().get("exports", {}).get("mirror_weaving_queue"):
        mirror_queue_markdown(queue)
    return item


def mirror_queue_markdown(queue: list[dict[str, Any]]) -> str | None:
    root = vault_root()
    if root is None:
        return None
    out_dir = root / "Assistant" / "Internal"
    out_dir.mkdir(parents=True, exist_ok=True)
    lines = [
        "---",
        "type: zayn-weaving-queue",
        f"updated_at: {utc_now_iso()}",
        "---",
        "",
        "# Weaving Queue",
        "",
    ]
    if not queue:
        lines.append("No pending woven notes.")
    for item in queue:
        lines.extend([
            f"## {item.get('proposed_title') or 'Untitled'}",
            "",
            f"- Status: {item.get('status')}",
            f"- Type: {item.get('note_type')}",
            f"- Path: `{item.get('path')}`",
            f"- Plan: `{item.get('plan_id')}`",
            "",
            item.get("summary") or "",
            "",
        ])
    path = out_dir / "Weaving Queue.md"
    path.write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")
    return str(path)


def unique_destination(path: Path, confirm_overwrite: bool) -> Path:
    if confirm_overwrite or not path.exists():
        return path
    stem = path.stem
    suffix = path.suffix
    parent = path.parent
    index = 2
    while True:
        candidate = parent / f"{stem} {index}{suffix}"
        if not candidate.exists():
            return candidate
        index += 1


def write_note(plan: WeaveNotePlan, *, confirm_overwrite: bool = False) -> str:
    out = unique_destination(absolute_destination(plan.destination.path), confirm_overwrite)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(plan.markdown.rstrip() + "\n", encoding="utf-8")
    return str(out)


def append_managed_section(path: Path, section_name: str, content: str) -> bool:
    marker = re.sub(r"[^A-Z0-9]+", "_", section_name.upper()).strip("_")
    start = f"<!-- ZAYN:{marker}_START -->"
    end = f"<!-- ZAYN:{marker}_END -->"
    current = path.read_text(encoding="utf-8") if path.exists() else f"# {path.stem}\n\n"
    block = f"{start}\n{content.rstrip()}\n{end}"
    if start in current and end in current:
        pattern = re.compile(re.escape(start) + r".*?" + re.escape(end), re.S)
        current = pattern.sub(block, current)
    else:
        current = current.rstrip() + f"\n\n## {section_name}\n\n{block}\n"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(current, encoding="utf-8")
    return True


def append_link_to_managed_section(path: Path, section_name: str, new_line: str) -> bool:
    """Add a line to a managed section without losing existing entries.

    Unlike append_managed_section (which replaces), this appends a single line
    to the existing block content if not already present.
    """
    marker = re.sub(r"[^A-Z0-9]+", "_", section_name.upper()).strip("_")
    start_tag = f"<!-- ZAYN:{marker}_START -->"
    end_tag = f"<!-- ZAYN:{marker}_END -->"

    if not path.exists():
        return append_managed_section(path, section_name, new_line)

    current = path.read_text(encoding="utf-8")
    if start_tag not in current or end_tag not in current:
        return append_managed_section(path, section_name, new_line)

    pattern = re.compile(re.escape(start_tag) + r"(.*?)" + re.escape(end_tag), re.S)
    match = pattern.search(current)
    if not match:
        return False

    existing_block = match.group(1)
    if new_line.strip() in existing_block:
        return False  # Already present

    updated_block = existing_block.rstrip() + "\n" + new_line.rstrip() + "\n"
    new_section = f"{start_tag}{updated_block}{end_tag}"
    current = pattern.sub(new_section, current)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(current, encoding="utf-8")
    return True


def apply_managed_updates(document_dir: Path, plan: WeaveNotePlan) -> list[str]:
    # Source note lives INSIDE the companion folder (document_dir / name.md)
    source_note = document_dir / f"{document_dir.name}.md"
    updated: list[str] = []
    for update in [*plan.source_note_updates, *plan.reading_map_updates]:
        target = update.target
        target_lower = target.lower()
        # Resolve target path
        if target == "Source.md" or ("source" in target_lower and target_lower.endswith(".md") and "/" not in target):
            path = source_note
        elif target == "Reading Map.md" or ("reading map" in target_lower and "/" not in target):
            path = document_dir / "Reading Map.md"
        elif target.startswith("01 Sources/") or target.startswith("02 Knowledge/"):
            # Absolute-style paths from new DeepSeek schema
            from engine.knowledge_weaving.validation import absolute_destination
            path = absolute_destination(target)
        else:
            continue
        append_managed_section(path, update.managed_section, update.content)
        updated.append(str(path))
    return updated
