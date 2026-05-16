"""Local document storage for Zayn (Phase 1, pre-database).

Owns where uploaded PDFs and extracted JSON live on disk, plus a simple JSON
manifest that maps ``document_id`` to its stored paths and metadata.

This is a deliberate temporary stand-in for the SQLite ``documents`` table. It
will be replaced when the database lands; keeping it isolated here makes that
swap easy. Local filesystem only — nothing leaves the machine.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

# engine/storage/document_store.py -> parents[2] = repo root
REPO_ROOT = Path(__file__).parents[2]
DOCUMENTS_DIR = REPO_ROOT / "data" / "documents"
ORIGINAL_DIR = DOCUMENTS_DIR / "original"
EXTRACTED_JSON_DIR = DOCUMENTS_DIR / "extracted_json"
MANIFEST_PATH = DOCUMENTS_DIR / "document_manifest.json"


def ensure_dirs() -> None:
    """Create the document storage directories if they do not exist."""
    ORIGINAL_DIR.mkdir(parents=True, exist_ok=True)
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


def save_extracted_json(document_id: str, parsed: dict) -> Path:
    """Save the parser's structured JSON for a document as UTF-8."""
    ensure_dirs()
    path = EXTRACTED_JSON_DIR / f"{document_id}.json"
    path.write_text(
        json.dumps(parsed, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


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
    return get_document(document_id)


def list_manifest_entries() -> list[dict]:
    """Return all manifest entries from SQLite, newest first."""
    from engine.db.repository import list_documents
    _migrate_manifest_if_needed()
    return list_documents()
