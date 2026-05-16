"""Document import / listing / segments API routes (Phase 1, pre-database).

Exposes the existing PyMuPDF parser through FastAPI:

  POST /documents/import            upload a PDF, store it, parse it
  GET  /documents                   list imported documents
  GET  /documents/{id}/segments     return a document's segments

Persistence is the JSON manifest in ``engine.storage.document_store`` — a
temporary stand-in until the SQLite database lands.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, File, HTTPException, UploadFile

from engine.document_parser.pymupdf_parser import parse_pdf_to_document_json
from engine.storage import document_store

logger = logging.getLogger("kalamreader.documents")

router = APIRouter(prefix="/documents", tags=["documents"])


def _new_document_id() -> str:
    """Generate a unique, sortable document id (e.g. doc_20260516_153012_a1b2c3)."""
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"doc_{stamp}_{uuid.uuid4().hex[:6]}"


@router.post("/import")
async def import_document(file: UploadFile | None = File(default=None)) -> dict:
    """Import a PDF: store the original, parse it, save extracted JSON."""
    # 1. Validate the upload.
    if file is None or not file.filename:
        raise HTTPException(status_code=400, detail="No file was uploaded.")
    original_filename = file.filename
    if not original_filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only .pdf files are supported.")

    try:
        contents = await file.read()
    finally:
        await file.close()
    if not contents:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    # 2. Store the original PDF under a collision-free document id.
    document_id = _new_document_id()
    stored_pdf_path = document_store.save_original_pdf(document_id, contents)

    # 3. Parse with the existing PyMuPDF parser.
    try:
        parsed = parse_pdf_to_document_json(stored_pdf_path)
    except Exception as exc:  # noqa: BLE001 - report cleanly, log the detail
        logger.exception("PDF parsing failed for %s", original_filename)
        raise HTTPException(
            status_code=500,
            detail=f"Failed to parse PDF ({type(exc).__name__}).") from exc

    # 4. Save extracted JSON and record the document in the manifest.
    extracted_json_path = document_store.save_extracted_json(document_id, parsed)
    page_count = parsed["document"]["page_count"]
    block_count = sum(len(page["blocks"]) for page in parsed["pages"])
    segment_count = len(parsed["segments"])

    entry = {
        "document_id": document_id,
        "original_filename": original_filename,
        "stored_pdf_path": document_store.repo_relative(stored_pdf_path),
        "extracted_json_path":
            document_store.repo_relative(extracted_json_path),
        "page_count": page_count,
        "block_count": block_count,
        "segment_count": segment_count,
        "parser": "pymupdf",
        "created_at": document_store.utc_now_iso(),
    }
    document_store.add_manifest_entry(document_id, entry)

    return {"status": "ok", **entry}


@router.get("")
def list_documents() -> list[dict]:
    """List imported documents (manifest entries, newest first)."""
    return document_store.list_manifest_entries()


@router.get("/{document_id}/segments")
def get_document_segments(document_id: str) -> dict:
    """Return the segments of a previously imported document."""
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

    return {"document_id": document_id, "segments": parsed.get("segments", [])}
