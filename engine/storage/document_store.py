"""Local document storage for Zayn (Phase 1, pre-database).

Owns where uploaded PDFs and extracted JSON live on disk, plus a simple JSON
manifest that maps ``document_id`` to its stored paths and metadata.

This is a deliberate temporary stand-in for the SQLite ``documents`` table. It
will be replaced when the database lands; keeping it isolated here makes that
swap easy. Local filesystem only — nothing leaves the machine.
"""

from __future__ import annotations

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from engine.paths import REPO_ROOT, DATA_DIR
from engine.storage.obsidian_workspace import delete_document_workspace

DOCUMENTS_DIR = DATA_DIR / "documents"
ORIGINAL_DIR = DOCUMENTS_DIR / "original"
TEXT_ORIGINAL_DIR = DOCUMENTS_DIR / "text"
EXTRACTED_JSON_DIR = DOCUMENTS_DIR / "extracted_json"
MANIFEST_PATH = DOCUMENTS_DIR / "document_manifest.json"

LARGE_DOCUMENT_THRESHOLD_PAGES = 75
DEFAULT_SECTION_SIZE_PAGES = 25
MISTRAL_SECTION_SIZE_PAGES = 70


def ensure_dirs() -> None:
    """Create the document storage directories if they do not exist."""
    ORIGINAL_DIR.mkdir(parents=True, exist_ok=True)
    TEXT_ORIGINAL_DIR.mkdir(parents=True, exist_ok=True)
    EXTRACTED_JSON_DIR.mkdir(parents=True, exist_ok=True)


def utc_now_iso() -> str:
    """Current UTC time as an ISO-8601 string (second precision)."""
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def repo_relative(path: str | Path) -> str:
    """Return ``path`` relative to the repo root when possible.

    API responses use repo-relative paths so raw absolute filesystem paths are
    not leaked to clients.
    """
    try:
        return str(Path(path).resolve().relative_to(REPO_ROOT.resolve()))
    except ValueError:
        return str(path)


def resolve_repo_path(path: str | Path) -> Path:
    """Resolve a repo-relative path (as stored in the manifest) to an absolute
    path. Absolute inputs are returned unchanged."""
    path = Path(path)
    return path if path.is_absolute() else (REPO_ROOT / path)


# --- file persistence -------------------------------------------------------
def save_original_pdf(document_id: str, contents: bytes) -> Path:
    """Save uploaded PDF bytes under a collision-free document-id filename."""
    ensure_dirs()
    path = ORIGINAL_DIR / f"{document_id}.pdf"
    path.write_bytes(contents)
    return path


def save_original_text(document_id: str, text: str) -> Path:
    """Save pasted source text under a collision-free document-id filename."""
    ensure_dirs()
    path = TEXT_ORIGINAL_DIR / f"{document_id}.txt"
    path.write_text(text, encoding="utf-8")
    return path


def load_original_text(entry: dict[str, Any]) -> str:
    path = resolve_repo_path(entry.get("stored_pdf_path") or "")
    if not path.exists():
        raise FileNotFoundError(f"Original text source missing: {path}")
    return path.read_text(encoding="utf-8")


def save_extracted_json(document_id: str, parsed: dict) -> Path:
    """Save the parser's structured JSON for a document as UTF-8."""
    ensure_dirs()
    path = EXTRACTED_JSON_DIR / f"{document_id}.json"
    path.write_text(
        json.dumps(parsed, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def sectioned_root(document_id: str) -> Path:
    return EXTRACTED_JSON_DIR / document_id


def sectioned_manifest_path(document_id: str) -> Path:
    return sectioned_root(document_id) / "manifest.json"


def sectioned_sections_dir(document_id: str) -> Path:
    return sectioned_root(document_id) / "sections"


def section_json_path(document_id: str, section: dict[str, Any]) -> Path:
    sectioned_sections_dir(document_id).mkdir(parents=True, exist_ok=True)
    return sectioned_sections_dir(document_id) / (
        f"{section['section_id']}__pages_{section['page_start']}_{section['page_end']}.json"
    )


def build_sections(document_id: str, page_count: int, section_size_pages: int = DEFAULT_SECTION_SIZE_PAGES) -> list[dict[str, Any]]:
    sections: list[dict[str, Any]] = []
    now = utc_now_iso()
    for index, page_start in enumerate(range(1, page_count + 1, section_size_pages)):
        page_end = min(page_count, page_start + section_size_pages - 1)
        section_id = f"section_{index + 1:04d}"
        sections.append({
            "section_id": section_id,
            "document_id": document_id,
            "index": index,
            "page_start": page_start,
            "page_end": page_end,
            "parser": "",
            "status": "pending",
            "segment_count": 0,
            "block_count": 0,
            "error_message": None,
            "extracted_json_path": "",
            "created_at": now,
            "updated_at": now,
        })
    return sections


def create_section_manifest(
    *,
    document_id: str,
    original_filename: str,
    stored_pdf_path: str,
    page_count: int,
    parser: str,
    section_size_pages: int = DEFAULT_SECTION_SIZE_PAGES,
) -> dict[str, Any]:
    manifest = {
        "document_id": document_id,
        "original_filename": original_filename,
        "stored_pdf_path": stored_pdf_path,
        "page_count": page_count,
        "import_mode": "large_document",
        "section_size_pages": section_size_pages,
        "total_sections": 0,
        "parsed_sections_count": 0,
        "active_section_index": 0,
        "parser_status": "pending",
        "parser": parser,
        "sections": build_sections(document_id, page_count, section_size_pages),
        "created_at": utc_now_iso(),
        "updated_at": utc_now_iso(),
    }
    manifest["total_sections"] = len(manifest["sections"])
    save_section_manifest(document_id, manifest)
    return manifest


def load_section_manifest(document_id: str) -> dict[str, Any] | None:
    path = sectioned_manifest_path(document_id)
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None


def save_section_manifest(document_id: str, manifest: dict[str, Any]) -> Path:
    root = sectioned_root(document_id)
    (root / "sections").mkdir(parents=True, exist_ok=True)
    manifest["parsed_sections_count"] = len([s for s in manifest.get("sections", []) if s.get("status") == "ready"])
    manifest["updated_at"] = utc_now_iso()
    path = sectioned_manifest_path(document_id)
    path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def save_section_json(document_id: str, section: dict[str, Any], parsed: dict) -> Path:
    path = section_json_path(document_id, section)
    path.write_text(json.dumps(parsed, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def delete_document_storage(entry: dict[str, Any]) -> None:
    """Best-effort removal of the imported PDF and extracted parser output."""
    # Remove the matching Obsidian workspace folder (no-op when Obsidian is disabled).
    try:
        delete_document_workspace(entry)
    except Exception:
        pass

    document_id = entry.get("document_id", "")
    paths: list[Path] = []
    stored_pdf_path = entry.get("stored_pdf_path")
    extracted_json_path = entry.get("extracted_json_path")
    if stored_pdf_path:
        paths.append(resolve_repo_path(stored_pdf_path))
    if extracted_json_path:
        paths.append(resolve_repo_path(extracted_json_path))
    paths.extend([
        sectioned_root(document_id),
        DATA_DIR / "conversations" / document_id,
        DATA_DIR / "artifacts" / document_id,
        DATA_DIR / "learning_traces" / f"{document_id}.json",
        DATA_DIR / "workspace_memory" / f"{document_id}.json",
    ])

    for path in paths:
        try:
            resolved = path.resolve()
        except OSError:
            resolved = path
        try:
            if resolved.is_dir():
                shutil.rmtree(resolved)
            elif resolved.exists():
                resolved.unlink()
        except OSError:
            # Deleting the library record should not be blocked by a stale file
            # handle. The next list pass filters missing records/paths anyway.
            pass

    audio_dir = DATA_DIR / "audio_cache" / "segments"
    if audio_dir.exists() and document_id:
        for audio_path in audio_dir.glob(f"{document_id}__*"):
            try:
                audio_path.unlink()
            except OSError:
                pass


def get_section(document_id: str, section_id: str) -> dict[str, Any] | None:
    manifest = load_section_manifest(document_id)
    if not manifest:
        return None
    return next((s for s in manifest.get("sections", []) if s.get("section_id") == section_id), None)


def active_section(document_id: str) -> dict[str, Any] | None:
    manifest = load_section_manifest(document_id)
    if not manifest:
        return None
    sections = manifest.get("sections") or []
    idx = int(manifest.get("active_section_index") or 0)
    if not sections:
        return None
    return sections[min(max(idx, 0), len(sections) - 1)]


def set_active_section(document_id: str, section_id: str) -> dict[str, Any] | None:
    manifest = load_section_manifest(document_id)
    if not manifest:
        return None
    for section in manifest.get("sections", []):
        if section.get("section_id") == section_id:
            manifest["active_section_index"] = section.get("index", 0)
            save_section_manifest(document_id, manifest)
            return section
    return None


def load_section_json(document_id: str, section_id: str) -> dict[str, Any] | None:
    section = get_section(document_id, section_id)
    if not section or not section.get("extracted_json_path"):
        return None
    path = resolve_repo_path(section["extracted_json_path"])
    if not path.exists():
        return None
    return load_extracted_json(path)


def ready_section_segments(document_id: str, *, include_skipped: bool = True) -> list[dict[str, Any]]:
    manifest = load_section_manifest(document_id)
    if not manifest:
        return []
    segments: list[dict[str, Any]] = []
    for section in manifest.get("sections", []):
        if section.get("status") != "ready":
            continue
        parsed = load_section_json(document_id, section["section_id"])
        if not parsed:
            continue
        for segment in parsed.get("segments", []):
            if include_skipped or not segment.get("is_skipped"):
                segments.append(segment)
    return segments


def find_segment(document_id: str, segment_id: str) -> dict[str, Any] | None:
    manifest = load_section_manifest(document_id)
    if manifest:
        for section in manifest.get("sections", []):
            if section.get("status") != "ready":
                continue
            parsed = load_section_json(document_id, section["section_id"])
            if not parsed:
                continue
            for segment in parsed.get("segments", []):
                if segment.get("id") == segment_id:
                    return segment
        return None
    entry = get_manifest_entry(document_id)
    if not entry:
        return None
    parsed = load_extracted_json(entry["extracted_json_path"])
    return next((s for s in parsed.get("segments", []) if s.get("id") == segment_id), None)


def load_extracted_json(path: str | Path) -> dict:
    """Load a previously saved extracted-JSON file."""
    return json.loads(resolve_repo_path(path).read_text(encoding="utf-8"))


# --- manifest / database ----------------------------------------------------
def _migrate_manifest_if_needed() -> None:
    """Migrate the legacy JSON manifest to SQLite on first use."""
    from engine.db.schema import init_db
    from engine.db.repository import list_documents, upsert_document

    init_db()
    if not MANIFEST_PATH.exists():
        return
        
    try:
        data = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            return
            
        existing_docs = {d["document_id"] for d in list_documents()}
        
        for doc_id, entry in data.items():
            if doc_id not in existing_docs:
                entry["document_id"] = doc_id
                upsert_document(entry)
                
    except (json.JSONDecodeError, UnicodeDecodeError, Exception):
        pass

def add_manifest_entry(document_id: str, entry: dict) -> None:
    """Add or replace a manifest entry for ``document_id`` in SQLite."""
    from engine.db.repository import upsert_document
    _migrate_manifest_if_needed()
    entry["document_id"] = document_id
    upsert_document(entry)


def get_manifest_entry(document_id: str) -> dict | None:
    """Return the manifest entry for ``document_id`` from SQLite, or None if absent."""
    from engine.db.repository import get_document
    _migrate_manifest_if_needed()
    entry = get_document(document_id)
    if entry:
        stored = entry.get("stored_pdf_path") or ""
        entry["source_kind"] = "text" if str(stored).lower().endswith(".txt") else "pdf"
        manifest = load_section_manifest(document_id)
        if manifest:
            entry.update({
                "import_mode": manifest.get("import_mode"),
                "section_size_pages": manifest.get("section_size_pages"),
                "total_sections": manifest.get("total_sections"),
                "parsed_sections_count": manifest.get("parsed_sections_count"),
                "active_section_index": manifest.get("active_section_index"),
                "parser_status": manifest.get("parser_status"),
                "sections": manifest.get("sections", []),
            })
    return entry


def list_manifest_entries() -> list[dict]:
    """Return all manifest entries from SQLite, newest first."""
    from engine.db.repository import list_documents
    _migrate_manifest_if_needed()
    docs = []
    for doc in list_documents():
        # Hide internal fixture/test records that can be created by validation
        # scripts but were never uploaded through the app library.
        stored = doc.get("stored_pdf_path") or ""
        source_kind = "text" if str(stored).lower().endswith(".txt") else "pdf"
        doc["source_kind"] = source_kind
        if not stored or source_kind not in {"pdf", "text"}:
            continue
        if not resolve_repo_path(stored).exists():
            continue
        manifest = load_section_manifest(doc.get("document_id", ""))
        if manifest:
            doc.update({
                "import_mode": manifest.get("import_mode"),
                "section_size_pages": manifest.get("section_size_pages"),
                "total_sections": manifest.get("total_sections"),
                "parsed_sections_count": manifest.get("parsed_sections_count"),
                "active_section_index": manifest.get("active_section_index"),
                "parser_status": manifest.get("parser_status"),
                "sections": manifest.get("sections", []),
            })
        docs.append(doc)
    return docs
