"""Document import / listing / segments / filter API routes (Phase 1).

  POST /documents/import                    upload a PDF, store it, parse it
  GET  /documents                           list imported documents
  GET  /documents/{id}/segments             return a document's segments
  GET  /documents/{id}/filters              current (or default) filter settings
  POST /documents/{id}/filters              apply filter settings to a document

Persistence is the JSON manifest in ``engine.storage.document_store`` — a
temporary stand-in until the SQLite database lands.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Body, File, Form, HTTPException, UploadFile

from engine.document_parser.base import VALID_PARSERS, ParserUnavailableError
from engine.document_parser.parser_registry import parse_pdf
from engine.filters import DEFAULT_FILTER_SETTINGS, apply_filters, normalize_settings
from engine.storage import document_store

logger = logging.getLogger("zayn.documents")

router = APIRouter(prefix="/documents", tags=["documents"])


def _new_document_id() -> str:
    """Generate a unique, sortable document id (e.g. doc_20260516_153012_a1b2c3)."""
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"doc_{stamp}_{uuid.uuid4().hex[:6]}"


def _load_document(document_id: str) -> tuple[dict, dict]:
    """Return ``(manifest_entry, parsed_json)`` for a document, or raise 404/500."""
    entry = document_store.get_manifest_entry(document_id)
    if entry is None:
        raise HTTPException(
            status_code=404, detail=f"Document not found: {document_id}")

    json_path = document_store.resolve_repo_path(entry["extracted_json_path"])
    if not json_path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"Extracted JSON missing for document: {document_id}")

    try:
        parsed = document_store.load_extracted_json(json_path)
    except Exception as exc:  # noqa: BLE001 - report cleanly, log the detail
        logger.exception("Failed to read extracted JSON for %s", document_id)
        raise HTTPException(
            status_code=500,
            detail="Failed to read the extracted document JSON.") from exc
    return entry, parsed


@router.post("/import")
async def import_document(
    file: UploadFile | None = File(default=None),
    parser: str = Form(default="pymupdf"),
) -> dict:
    """Import a PDF: store the original, parse it, save extracted JSON.

    The ``parser`` form field selects the backend: ``pymupdf`` (default),
    ``docling``, or ``auto``.
    """
    if file is None or not file.filename:
        raise HTTPException(status_code=400, detail="No file was uploaded.")
    original_filename = file.filename
    if not original_filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400, detail="Only .pdf files are supported.")
    if parser not in VALID_PARSERS:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown parser '{parser}'. Valid parsers: "
                   f"{', '.join(VALID_PARSERS)}.")

    try:
        contents = await file.read()
    finally:
        await file.close()
    if not contents:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    document_id = _new_document_id()
    stored_pdf_path = document_store.save_original_pdf(document_id, contents)

    try:
        parsed = parse_pdf(stored_pdf_path, parser=parser)
    except ParserUnavailableError as exc:
        # e.g. parser=docling requested but Docling is not usable here.
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001 - report cleanly, log the detail
        logger.exception(
            "PDF parsing failed for %s (parser=%s)", original_filename, parser)
        raise HTTPException(
            status_code=500,
            detail=f"Failed to parse PDF ({type(exc).__name__}).") from exc

    extracted_json_path = document_store.save_extracted_json(document_id, parsed)
    entry = {
        "document_id": document_id,
        "original_filename": original_filename,
        "stored_pdf_path": document_store.repo_relative(stored_pdf_path),
        "extracted_json_path":
            document_store.repo_relative(extracted_json_path),
        "page_count": parsed["document"]["page_count"],
        "block_count": sum(len(page["blocks"]) for page in parsed["pages"]),
        "segment_count": len(parsed["segments"]),
        "parser": parsed["document"].get("parser", parser),
        "created_at": document_store.utc_now_iso(),
    }
    document_store.add_manifest_entry(document_id, entry)
    return {"status": "ok", **entry}


@router.get("")
def list_documents() -> list[dict]:
    """List imported documents (manifest entries, newest first)."""
    return document_store.list_manifest_entries()


@router.get("/{document_id}/segments")
def get_document_segments(
    document_id: str, include_skipped: bool = False,
) -> dict:
    """Return a document's segments.

    By default only the non-skipped reading stream is returned; pass
    ``?include_skipped=true`` to also get filtered-out segments (for debugging).
    """
    _entry, parsed = _load_document(document_id)
    segments = parsed.get("segments", [])
    if not include_skipped:
        segments = [s for s in segments if not s.get("is_skipped")]
    return {"document_id": document_id, "segments": segments}


@router.get("/{document_id}/filters")
def get_document_filters(document_id: str) -> dict:
    """Return the document's saved filter settings, or the defaults."""
    entry, _parsed = _load_document(document_id)
    saved = entry.get("filter_settings")
    settings = normalize_settings(saved) if saved else dict(
        normalize_settings(DEFAULT_FILTER_SETTINGS))
    return {"document_id": document_id, "settings": settings}


@router.post("/{document_id}/filters")
def apply_document_filters(
    document_id: str, payload: dict = Body(default={}),
) -> dict:
    """Apply filter settings to a document and persist them.

    Recomputes every segment's clean TTS text and skip state from the
    untouched ``original_text`` + page geometry, rewrites the extracted JSON,
    and saves the settings on the manifest entry.
    """
    entry, parsed = _load_document(document_id)

    raw_settings = payload.get("settings", payload)
    result = apply_filters(parsed, raw_settings)

    # Persist: full segment set (incl. skipped) in the JSON, settings on entry.
    parsed["segments"] = result["all_segments"]
    document_store.save_extracted_json(document_id, parsed)
    entry["filter_settings"] = result["settings"]
    document_store.add_manifest_entry(document_id, entry)

    stats = result["stats"]
    logger.info(
        "filters applied | doc=%s before=%s after=%s skipped=%s reasons=%s",
        document_id, stats["segment_count_before"],
        stats["segment_count_after"], stats["skipped_segment_count"],
        stats["skip_reasons"])

    return {
        "status": "ok",
        "document_id": document_id,
        "settings": result["settings"],
        "segment_count_before": stats["segment_count_before"],
        "segment_count_after": stats["segment_count_after"],
        "skipped_segment_count": stats["skipped_segment_count"],
        "skip_reasons": stats["skip_reasons"],
        "segments": result["visible_segments"],
    }
