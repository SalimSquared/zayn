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

from fastapi import APIRouter, Body, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field

from engine.document_parser.base import PARSER_MISTRAL_OCR, VALID_PARSERS, ParserUnavailableError
from engine.document_parser.parser_registry import parse_pdf
from engine.document_parser.providers.mistral_ocr_provider import estimate_cost_usd
from engine.document_parser.pymupdf_parser import pdf_page_count
from engine.document_parser.text_parser import (
    MAX_TEXT_IMPORT_CHARS,
    normalize_pasted_text,
    parse_text_to_document_json,
    title_from_text,
)
from engine.assistant import document_context as assistant_document_context
from engine.filters import DEFAULT_FILTER_SETTINGS, apply_filters, normalize_settings
from engine.storage import document_store
from engine.storage.obsidian_workspace import ensure_document_workspace
from engine.db import repository
from engine.projects import service as project_service

logger = logging.getLogger("zayn.documents")

router = APIRouter(prefix="/documents", tags=["documents"])

try:
    import pymupdf
except ImportError:
    import fitz as pymupdf


def _new_document_id() -> str:
    """Generate a unique, sortable document id (e.g. doc_20260516_153012_a1b2c3)."""
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    return f"doc_{stamp}_{uuid.uuid4().hex[:6]}"


class TextImportRequest(BaseModel):
    title: str | None = Field(default=None, max_length=180)
    text: str = Field(min_length=1, max_length=MAX_TEXT_IMPORT_CHARS)
    project_id: str | None = None


class TextUpdateRequest(BaseModel):
    title: str | None = Field(default=None, max_length=180)
    text: str = Field(min_length=1, max_length=MAX_TEXT_IMPORT_CHARS)


def _clean_text_title(title: str | None, text: str) -> str:
    cleaned = " ".join((title or "").split()).strip()
    if not cleaned:
        cleaned = title_from_text(text)
    if not cleaned.lower().endswith(".txt"):
        cleaned = f"{cleaned}.txt"
    return cleaned[:180]


def _text_entry(document_id: str, title: str, source_path: str, parsed: dict, created_at: str | None = None) -> dict:
    return {
        "document_id": document_id,
        "original_filename": title,
        "stored_pdf_path": source_path,
        "extracted_json_path": document_store.repo_relative(document_store.save_extracted_json(document_id, parsed)),
        "page_count": parsed["document"]["page_count"],
        "block_count": sum(len(page["blocks"]) for page in parsed["pages"]),
        "segment_count": len(parsed["segments"]),
        "parser": "pasted_text",
        "source_kind": "text",
        "created_at": created_at or document_store.utc_now_iso(),
        "updated_at": document_store.utc_now_iso(),
    }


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


def _section_visible_segments(parsed: dict, include_skipped: bool = False) -> list[dict]:
    segments = parsed.get("segments", [])
    return segments if include_skipped else [s for s in segments if not s.get("is_skipped")]


def _rebuild_ready_section_index(document_id: str) -> None:
    repository.rebuild_segment_index(
        document_id,
        document_store.ready_section_segments(document_id, include_skipped=True),
    )


def _section_cloud_cost(section: dict) -> dict:
    pages = max(0, int(section["page_end"]) - int(section["page_start"]) + 1)
    return {
        "pages": pages,
        "page_start": section["page_start"],
        "page_end": section["page_end"],
        "estimated_cost_usd": estimate_cost_usd(pages),
        "message": "Cloud parsing requires confirmation.",
    }


def _parse_section(
    document_id: str,
    section_id: str,
    parser: str | None = None,
    confirm_cloud_cost: bool = False,
    crop_margins: dict | None = None,
) -> dict:
    entry = document_store.get_manifest_entry(document_id)
    manifest = document_store.load_section_manifest(document_id)
    if not manifest:
        raise HTTPException(status_code=404, detail="Sectioned document not found.")
    section = next((s for s in manifest["sections"] if s["section_id"] == section_id), None)
    if not section:
        raise HTTPException(status_code=404, detail="Section not found.")
    selected_parser = parser or manifest.get("parser") or (entry or {}).get("parser", "pymupdf")
    if selected_parser not in VALID_PARSERS:
        raise HTTPException(status_code=400, detail=f"Unknown parser '{selected_parser}'.")
    if selected_parser == PARSER_MISTRAL_OCR and not confirm_cloud_cost:
        raise HTTPException(status_code=400, detail=_section_cloud_cost(section))

    section["status"] = "parsing"
    section["updated_at"] = document_store.utc_now_iso()
    document_store.save_section_manifest(document_id, manifest)
    stored_pdf_path = document_store.resolve_repo_path((entry or manifest)["stored_pdf_path"])
    try:
        parse_kwargs = {
            "parser": selected_parser,
            "page_start": section["page_start"],
            "page_end": section["page_end"],
        }
        if selected_parser == PARSER_MISTRAL_OCR and crop_margins:
            parse_kwargs["crop_margins"] = crop_margins
        parsed = parse_pdf(stored_pdf_path, **parse_kwargs)
    except ParserUnavailableError as exc:
        logger.warning(
            "Section parser unavailable for %s/%s parser=%s: %s",
            document_id,
            section_id,
            selected_parser,
            exc,
        )
        section["status"] = "failed"
        section["error_message"] = str(exc)
        section["updated_at"] = document_store.utc_now_iso()
        manifest["parser_status"] = "failed"
        document_store.save_section_manifest(document_id, manifest)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception(
            "Section parse failed for %s/%s with parser=%s",
            document_id,
            section_id,
            selected_parser,
        )
        section["status"] = "failed"
        section["error_message"] = (
            f"{selected_parser} failed for pages "
            f"{section['page_start']}-{section['page_end']} "
            f"({type(exc).__name__})."
        )
        section["updated_at"] = document_store.utc_now_iso()
        manifest["parser_status"] = "failed"
        document_store.save_section_manifest(document_id, manifest)
        raise HTTPException(status_code=500, detail=section["error_message"]) from exc

    saved_settings = (entry or {}).get("filter_settings")
    if saved_settings:
        result = apply_filters(parsed, saved_settings)
        parsed["segments"] = result["all_segments"]

    path = document_store.save_section_json(document_id, section, parsed)
    section["parser"] = parsed.get("document", {}).get("parser", selected_parser)
    if selected_parser == PARSER_MISTRAL_OCR:
        section["ocr_crop_margins"] = parsed.get("document", {}).get("ocr_crop_margins") or crop_margins or {}
    section["status"] = "ready"
    section["segment_count"] = len(parsed.get("segments", []))
    section["block_count"] = sum(len(page.get("blocks", [])) for page in parsed.get("pages", []))
    section["extracted_json_path"] = document_store.repo_relative(path)
    section["updated_at"] = document_store.utc_now_iso()
    manifest["parser_status"] = "ready"
    document_store.save_section_manifest(document_id, manifest)
    document_store.set_active_section(document_id, section_id)
    _rebuild_ready_section_index(document_id)

    if entry:
        entry["extracted_json_path"] = document_store.repo_relative(path)
        entry["block_count"] = sum(s.get("block_count", 0) for s in manifest.get("sections", []))
        entry["segment_count"] = sum(s.get("segment_count", 0) for s in manifest.get("sections", []))
        entry["parser"] = section["parser"]
        document_store.add_manifest_entry(document_id, entry)
    if document_store.get_manifest_entry(document_id):
        try:
            assistant_document_context.build_document_map(document_id)
        except Exception:  # noqa: BLE001
            logger.exception("Failed to update document map for %s", document_id)
    return section


@router.post("/import")
async def import_document(
    file: UploadFile | None = File(default=None),
    parser: str = Form(default="auto"),
    project_id: str | None = Form(default=None),
) -> dict:
    """Import a PDF: store the original, parse it, save extracted JSON.

    The ``parser`` form field selects the extraction/OCR mode. ``auto`` is the
    normal Advanced default. ``mistral_ocr`` registers sectioned pages first and
    waits for explicit cloud-cost confirmation before running paid OCR.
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
        page_count = pdf_page_count(stored_pdf_path)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"Could not read PDF metadata ({type(exc).__name__}).") from exc

    if page_count > document_store.LARGE_DOCUMENT_THRESHOLD_PAGES or parser == PARSER_MISTRAL_OCR:
        large_parser = "docling" if parser == "auto" else parser
        manifest = document_store.create_section_manifest(
            document_id=document_id,
            original_filename=original_filename,
            stored_pdf_path=document_store.repo_relative(stored_pdf_path),
            page_count=page_count,
            parser=large_parser,
            section_size_pages=(
                document_store.MISTRAL_SECTION_SIZE_PAGES
                if large_parser == PARSER_MISTRAL_OCR
                else document_store.DEFAULT_SECTION_SIZE_PAGES
            ),
        )
        first = manifest["sections"][0]
        if large_parser != PARSER_MISTRAL_OCR:
            try:
                first = _parse_section(document_id, first["section_id"], parser=large_parser)
            except HTTPException:
                # Keep the document registered even if section 1 fails; user can retry
                # or adjust the parser section-by-section without losing the import.
                pass
        manifest = document_store.load_section_manifest(document_id) or manifest
        first = manifest["sections"][0]
        entry = {
            "document_id": document_id,
            "original_filename": original_filename,
            "stored_pdf_path": document_store.repo_relative(stored_pdf_path),
            "extracted_json_path": first.get("extracted_json_path") or document_store.repo_relative(document_store.sectioned_manifest_path(document_id)),
            "page_count": page_count,
            "block_count": sum(s.get("block_count", 0) for s in manifest.get("sections", [])),
            "segment_count": sum(s.get("segment_count", 0) for s in manifest.get("sections", [])),
            "parser": first.get("parser") or large_parser,
            "created_at": document_store.utc_now_iso(),
        }
        document_store.add_manifest_entry(document_id, entry)
        try:
            ensure_document_workspace(entry)
            if project_id:
                project_service.link_document(project_id, document_id)
        except Exception:
            logger.exception("Failed to create Obsidian workspace for %s", document_id)
        return {
            "status": "ok",
            **entry,
            "import_mode": "large_document",
            "section_size_pages": manifest["section_size_pages"],
            "total_sections": manifest["total_sections"],
            "parsed_sections_count": manifest["parsed_sections_count"],
            "active_section_index": manifest["active_section_index"],
            "parser_status": manifest["parser_status"],
            "sections": manifest["sections"],
            "first_section_status": first.get("status"),
            "message": (
                "Cloud OCR selected. Zayn registered the document and is waiting for cost confirmation."
                if large_parser == PARSER_MISTRAL_OCR
                else "Large document detected. Zayn uses Advanced parsing section-by-section by default."
            ),
        }

    try:
        parsed = parse_pdf(stored_pdf_path, parser=parser)
    except ParserUnavailableError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001 - report cleanly, log the detail
        logger.exception("PDF parsing failed for %s (parser=%s)", original_filename, parser)
        raise HTTPException(status_code=500, detail=f"Failed to parse PDF ({type(exc).__name__}).") from exc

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
    repository.rebuild_segment_index(document_id, parsed.get("segments", []))
    try:
        ensure_document_workspace(entry)
        if project_id:
            project_service.link_document(project_id, document_id)
    except Exception:
        logger.exception("Failed to create Obsidian workspace for %s", document_id)
    return {"status": "ok", **entry}


@router.post("/import-text")
def import_text_document(payload: TextImportRequest) -> dict:
    """Import pasted text as a first-class Zayn document."""
    normalized = normalize_pasted_text(payload.text)
    if not normalized:
        raise HTTPException(status_code=400, detail="Pasted text is empty.")
    document_id = _new_document_id()
    title = _clean_text_title(payload.title, normalized)
    source_path = document_store.save_original_text(document_id, normalized)
    try:
        parsed = parse_text_to_document_json(
            normalized,
            title=title,
            source_path=document_store.repo_relative(source_path),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    entry = _text_entry(
        document_id,
        title,
        document_store.repo_relative(source_path),
        parsed,
    )
    document_store.add_manifest_entry(document_id, entry)
    repository.rebuild_segment_index(document_id, parsed.get("segments", []))
    try:
        ensure_document_workspace(entry)
        if payload.project_id:
            project_service.link_document(payload.project_id, document_id)
        assistant_document_context.build_document_map(document_id)
    except Exception:
        logger.exception("Failed to create text document workspace for %s", document_id)
    return {"status": "ok", **entry}


@router.get("")
def list_documents() -> list[dict]:
    """List imported documents (manifest entries, newest first)."""
    return document_store.list_manifest_entries()


@router.delete("/{document_id}")
def delete_document(document_id: str) -> dict:
    """Remove an imported document from Zayn's local library."""
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    document_store.delete_document_storage(entry)
    try:
        project_service.unlink_document_from_all_projects(document_id)
    except Exception:
        logger.exception("Failed to unlink deleted document %s from projects", document_id)
    deleted = repository.delete_document(document_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    return {"status": "ok", "document_id": document_id, "deleted": True}


@router.get("/{document_id}/text")
def get_text_document_source(document_id: str) -> dict:
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    if entry.get("source_kind") != "text":
        raise HTTPException(status_code=400, detail="This document was not created from pasted text.")
    try:
        text = document_store.load_original_text(entry)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Original pasted text file is missing.") from exc
    return {
        "document_id": document_id,
        "title": entry.get("original_filename") or "Pasted Text.txt",
        "text": text,
        "character_count": len(text),
    }


@router.patch("/{document_id}/text")
def update_text_document_source(document_id: str, payload: TextUpdateRequest) -> dict:
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    if entry.get("source_kind") != "text":
        raise HTTPException(status_code=400, detail="Only pasted-text documents can be edited here.")

    normalized = normalize_pasted_text(payload.text)
    if not normalized:
        raise HTTPException(status_code=400, detail="Pasted text is empty.")

    title = _clean_text_title(payload.title or entry.get("original_filename"), normalized)
    source_path = document_store.save_original_text(document_id, normalized)
    try:
        parsed = parse_text_to_document_json(
            normalized,
            title=title,
            source_path=document_store.repo_relative(source_path),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    updated = _text_entry(
        document_id,
        title,
        document_store.repo_relative(source_path),
        parsed,
        created_at=entry.get("created_at"),
    )
    document_store.add_manifest_entry(document_id, updated)
    repository.rebuild_segment_index(document_id, parsed.get("segments", []))
    try:
        ensure_document_workspace(updated)
        assistant_document_context.build_document_map(document_id)
    except Exception:
        logger.exception("Failed to refresh text document workspace for %s", document_id)
    return {"status": "ok", **updated}


@router.get("/{document_id}/segments")
def get_document_segments(
    document_id: str, include_skipped: bool = False,
) -> dict:
    """Return a document's segments.

    By default only the non-skipped reading stream is returned; pass
    ``?include_skipped=true`` to also get filtered-out segments (for debugging).
    """
    manifest = document_store.load_section_manifest(document_id)
    if manifest:
        section = document_store.active_section(document_id)
        if not section:
            return {"document_id": document_id, "segments": [], "section": None, "sections": manifest.get("sections", [])}
        parsed = document_store.load_section_json(document_id, section["section_id"])
        segments = _section_visible_segments(parsed or {}, include_skipped=include_skipped)
        return {"document_id": document_id, "segments": segments, "section": section, "sections": manifest.get("sections", [])}

    _entry, parsed = _load_document(document_id)
    segments = parsed.get("segments", [])
    if not include_skipped:
        segments = [s for s in segments if not s.get("is_skipped")]
    return {"document_id": document_id, "segments": segments}


@router.get("/{document_id}/sections")
def list_document_sections(document_id: str) -> dict:
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    manifest = document_store.load_section_manifest(document_id)
    if not manifest:
        return {"document_id": document_id, "import_mode": "normal", "sections": []}
    return {"document_id": document_id, **manifest}


@router.get("/{document_id}/coverage")
def get_document_coverage(document_id: str) -> dict:
    if not document_store.get_manifest_entry(document_id):
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    return assistant_document_context.get_document_coverage(document_id)


@router.get("/{document_id}/map")
def get_document_map(document_id: str) -> dict:
    if not document_store.get_manifest_entry(document_id):
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    return assistant_document_context.ensure_document_map(document_id)


@router.get("/{document_id}/sections/{section_id}")
def get_document_section(document_id: str, section_id: str) -> dict:
    section = document_store.get_section(document_id, section_id)
    if not section:
        raise HTTPException(status_code=404, detail="Section not found.")
    return {"document_id": document_id, "section": section}


@router.get("/{document_id}/preview/page/{page_number}")
def preview_document_page(document_id: str, page_number: int, width: int = 900) -> Response:
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    if entry.get("source_kind") == "text":
        raise HTTPException(status_code=400, detail="Pasted-text documents do not have PDF page previews.")
    pdf_path = document_store.resolve_repo_path(entry["stored_pdf_path"])
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail="Original PDF file is missing.")
    doc = pymupdf.open(pdf_path)
    try:
        if page_number < 1 or page_number > doc.page_count:
            raise HTTPException(status_code=404, detail="Page not found.")
        page = doc[page_number - 1]
        target_width = min(1600, max(320, int(width or 900)))
        zoom = target_width / max(1, float(page.rect.width))
        pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
        return Response(
            content=pix.tobytes("png"),
            media_type="image/png",
            headers={"Cache-Control": "private, max-age=600"},
        )
    finally:
        doc.close()


@router.post("/{document_id}/sections/{section_id}/parse")
def parse_document_section(
    document_id: str,
    section_id: str,
    parser: str = Body(default=None, embed=True),
    confirm_cloud_cost: bool = Body(default=False, embed=True),
    crop_margins: dict = Body(default=None, embed=True),
) -> dict:
    section = _parse_section(
        document_id,
        section_id,
        parser=parser,
        confirm_cloud_cost=confirm_cloud_cost,
        crop_margins=crop_margins,
    )
    parsed = document_store.load_section_json(document_id, section_id) or {}
    return {
        "status": "ok",
        "document_id": document_id,
        "section": section,
        "segments": _section_visible_segments(parsed),
    }


@router.post("/{document_id}/cloud-parse/estimate")
def estimate_cloud_parse(document_id: str, payload: dict = Body(default={})) -> dict:
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        raise HTTPException(status_code=404, detail="Document not found.")
    if entry.get("source_kind") == "text":
        raise HTTPException(status_code=400, detail="Pasted-text documents do not need OCR.")
    manifest = document_store.load_section_manifest(document_id)
    section_id = payload.get("section_id")
    scope = payload.get("scope") or ("section" if section_id else "full_document")
    if scope == "section":
        if not manifest:
            pages = int(entry.get("page_count") or 0)
            return {
                "document_id": document_id,
                "scope": "document",
                "pages": pages,
                "page_start": 1,
                "page_end": pages,
                "estimated_cost_usd": estimate_cost_usd(pages),
            }
        section = next(
            (s for s in manifest.get("sections", []) if s.get("section_id") == section_id),
            None,
        )
        if not section:
            section = document_store.active_section(document_id)
        if not section:
            raise HTTPException(status_code=404, detail="Section not found.")
        return {"document_id": document_id, "scope": "section", **_section_cloud_cost(section)}

    pages = int((manifest or entry).get("page_count") or 0)
    return {
        "document_id": document_id,
        "scope": "full_document",
        "pages": pages,
        "page_start": 1,
        "page_end": pages,
        "estimated_cost_usd": estimate_cost_usd(pages),
        "section_count": len((manifest or {}).get("sections", [])),
    }


@router.get("/{document_id}/sections/{section_id}/segments")
def get_document_section_segments(document_id: str, section_id: str, include_skipped: bool = False) -> dict:
    section = document_store.get_section(document_id, section_id)
    if not section:
        raise HTTPException(status_code=404, detail="Section not found.")
    document_store.set_active_section(document_id, section_id)
    if section.get("status") != "ready":
        return {"document_id": document_id, "section": section, "segments": []}
    parsed = document_store.load_section_json(document_id, section_id) or {}
    return {"document_id": document_id, "section": section, "segments": _section_visible_segments(parsed, include_skipped=include_skipped)}


@router.post("/{document_id}/sections/parse-next")
def parse_next_document_section(document_id: str, parser: str = Body(default=None, embed=True)) -> dict:
    manifest = document_store.load_section_manifest(document_id)
    if not manifest:
        raise HTTPException(status_code=400, detail="Document is not sectioned.")
    current = int(manifest.get("active_section_index") or 0)
    for section in manifest.get("sections", [])[current + 1:]:
        if section.get("status") != "ready":
            return parse_document_section(document_id, section["section_id"], parser=parser)
    raise HTTPException(status_code=400, detail="No pending next section.")


@router.post("/{document_id}/prepare-full")
def prepare_full_document(
    document_id: str,
    parser: str = Body(default="pymupdf", embed=True),
    confirm_cloud_cost: bool = Body(default=False, embed=True),
) -> dict:
    """Prepare every pending section for a short/medium sectioned document.

    This v1 endpoint runs sequentially and is intended for documents around
    100 pages or less. Cloud OCR still requires explicit cost confirmation.
    """
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    manifest = document_store.load_section_manifest(document_id)
    if not manifest:
        return {
            "status": "ok",
            "document_id": document_id,
            "message": "Document is already stored as a normal full-document parse.",
            "coverage": assistant_document_context.get_document_coverage(document_id),
            "sections": [],
        }
    if parser not in VALID_PARSERS:
        raise HTTPException(status_code=400, detail=f"Unknown parser '{parser}'.")
    if parser == PARSER_MISTRAL_OCR and not confirm_cloud_cost:
        pages = int(manifest.get("page_count") or 0)
        raise HTTPException(status_code=400, detail={
            "message": "Cloud parsing requires confirmation.",
            "pages": pages,
            "estimated_cost_usd": estimate_cost_usd(pages),
        })
    page_count = int(manifest.get("page_count") or 0)
    if page_count > 100 and parser != PARSER_MISTRAL_OCR:
        raise HTTPException(
            status_code=400,
            detail="Prepare full document is currently limited to 100 pages for local parsers. Prepare sections individually for larger books.",
        )

    parsed: list[dict] = []
    failed: list[dict] = []
    for section in manifest.get("sections", []):
        if section.get("status") == "ready":
            continue
        try:
            parsed_section = _parse_section(
                document_id,
                section["section_id"],
                parser=parser,
                confirm_cloud_cost=confirm_cloud_cost,
            )
            parsed.append(parsed_section)
        except HTTPException as exc:
            failed.append({
                "section_id": section.get("section_id"),
                "detail": exc.detail,
            })

    manifest = document_store.load_section_manifest(document_id) or manifest
    coverage = assistant_document_context.get_document_coverage(document_id)
    try:
        assistant_document_context.build_document_map(document_id)
    except Exception:  # noqa: BLE001
        logger.exception("Failed to refresh document map for %s", document_id)
    return {
        "status": "ok" if not failed else "partial",
        "document_id": document_id,
        "parser": parser,
        "parsed_count": len(parsed),
        "failed_count": len(failed),
        "failed": failed,
        "coverage": coverage,
        "sections": manifest.get("sections", []),
    }


@router.get("/{document_id}/filters")
def get_document_filters(document_id: str) -> dict:
    """Return the document's saved filter settings, or the defaults."""
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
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
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    manifest = document_store.load_section_manifest(document_id)
    if manifest:
        raw_settings = payload.get("settings", payload)
        visible_segments: list[dict] = []
        stats = None
        for section in manifest.get("sections", []):
            if section.get("status") != "ready":
                continue
            parsed = document_store.load_section_json(document_id, section["section_id"])
            if not parsed:
                continue
            result = apply_filters(parsed, raw_settings)
            parsed["segments"] = result["all_segments"]
            document_store.save_section_json(document_id, section, parsed)
            if section.get("index") == manifest.get("active_section_index", 0):
                visible_segments = result["visible_segments"]
                stats = result["stats"]
        entry["filter_settings"] = normalize_settings(raw_settings)
        document_store.add_manifest_entry(document_id, entry)
        _rebuild_ready_section_index(document_id)
        stats = stats or {"segment_count_before": 0, "segment_count_after": 0, "skipped_segment_count": 0, "skip_reasons": {}}
        return {
            "status": "ok",
            "document_id": document_id,
            "settings": entry["filter_settings"],
            "segment_count_before": stats["segment_count_before"],
            "segment_count_after": stats["segment_count_after"],
            "skipped_segment_count": stats["skipped_segment_count"],
            "skip_reasons": stats["skip_reasons"],
            "segments": visible_segments,
        }

    entry, parsed = _load_document(document_id)

    raw_settings = payload.get("settings", payload)
    result = apply_filters(parsed, raw_settings)

    # Persist: full segment set (incl. skipped) in the JSON, settings on entry.
    parsed["segments"] = result["all_segments"]
    document_store.save_extracted_json(document_id, parsed)
    entry["filter_settings"] = result["settings"]
    document_store.add_manifest_entry(document_id, entry)
    repository.rebuild_segment_index(document_id, parsed.get("segments", []))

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


@router.get("/{document_id}/audit")
def get_document_audit(document_id: str) -> dict:
    """Return an extraction-quality audit for the document."""
    from engine.document_parser.audit import analyze_document, recommend_from_analysis
    
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    manifest = document_store.load_section_manifest(document_id)
    if manifest:
        section = document_store.active_section(document_id)
        if not section or section.get("status") != "ready":
            raise HTTPException(status_code=400, detail="Current section is not parsed yet.")
        parsed = document_store.load_section_json(document_id, section["section_id"]) or {}
    else:
        entry, parsed = _load_document(document_id)
    analysis = analyze_document(parsed)
    recommendation = recommend_from_analysis(analysis)
    
    stats = analysis["stats"]
    return {
        "document_id": document_id,
        "parser": entry.get("parser", "pymupdf"),
        "page_count": stats["page_count"],
        "block_count": stats["block_count"],
        "segment_count": stats["segment_count"],
        "average_chars_per_page": stats["avg_chars_per_page"],
        "language_counts": stats["language_counts"],
        "warnings": analysis["warnings"],
        "repeated_headers_footers": analysis["repeated_headers_footers"],
        "page_number_candidates": analysis["page_number_candidates"],
        "edge_block_count": stats["edge_block_count"],
        "possible_multi_column": analysis["extraction_flags"]["possible_multi_column"],
        "possible_scanned": analysis["extraction_flags"]["possible_scanned"],
        "recommendation": recommendation["verdict"],
        "recommendation_reason": recommendation["reason"],
    }


@router.post("/{document_id}/reprocess")
def reprocess_document(
    document_id: str,
    parser: str = Body(default="pymupdf", embed=True),
) -> dict:
    """Reprocess an existing document with a different parser."""
    if parser not in VALID_PARSERS:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown parser '{parser}'. Valid parsers: {', '.join(VALID_PARSERS)}."
        )

    entry = document_store.get_manifest_entry(document_id)
    if entry is None:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    if entry.get("source_kind") == "text":
        raise HTTPException(
            status_code=400,
            detail="Pasted-text documents do not need OCR or PDF reprocessing. Use Edit Text instead.",
        )

    stored_pdf_path = document_store.resolve_repo_path(entry["stored_pdf_path"])
    if not stored_pdf_path.exists():
        raise HTTPException(status_code=404, detail="Original PDF file is missing.")

    manifest = document_store.load_section_manifest(document_id)
    if manifest:
        section = document_store.active_section(document_id)
        if not section:
            raise HTTPException(status_code=400, detail="No active section for this large document.")
        parsed_section = _parse_section(document_id, section["section_id"], parser=parser)
        parsed = document_store.load_section_json(document_id, parsed_section["section_id"]) or {}
        manifest = document_store.load_section_manifest(document_id) or manifest
        entry = document_store.get_manifest_entry(document_id) or entry
        return {
            "status": "ok",
            "document_id": document_id,
            "parser": parsed_section.get("parser", parser),
            "page_count": entry.get("page_count", 0),
            "segment_count": parsed_section.get("segment_count", len(parsed.get("segments", []))),
        }

    try:
        parsed = parse_pdf(stored_pdf_path, parser=parser)
    except ParserUnavailableError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        logger.exception("PDF reprocessing failed for %s (parser=%s)", document_id, parser)
        raise HTTPException(
            status_code=500,
            detail=f"Failed to reparse PDF ({type(exc).__name__})."
        ) from exc

    # If filters were previously applied, re-apply them if possible
    saved_settings = entry.get("filter_settings")
    if saved_settings:
        result = apply_filters(parsed, saved_settings)
        parsed["segments"] = result["all_segments"]

    extracted_json_path = document_store.save_extracted_json(document_id, parsed)
    
    entry["extracted_json_path"] = document_store.repo_relative(extracted_json_path)
    entry["page_count"] = parsed["document"]["page_count"]
    entry["block_count"] = sum(len(page["blocks"]) for page in parsed["pages"])
    entry["segment_count"] = len(parsed["segments"])
    entry["parser"] = parsed["document"].get("parser", parser)
    
    document_store.add_manifest_entry(document_id, entry)
    repository.rebuild_segment_index(document_id, parsed.get("segments", []))
    
    return {
        "status": "ok",
        "document_id": document_id,
        "parser": entry["parser"],
        "page_count": entry["page_count"],
        "segment_count": entry["segment_count"],
    }


@router.get("/{document_id}/search")
def search_document(document_id: str, q: str, limit: int = 10) -> dict:
    """Search for text within a document's segments."""
    if not q or not q.strip():
        raise HTTPException(status_code=400, detail="Search query 'q' cannot be empty.")
        
    entry = document_store.get_manifest_entry(document_id)
    if entry is None:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")

    results = repository.search_document_segments(document_id, q.strip(), limit=limit)
    return {
        "document_id": document_id,
        "query": q.strip(),
        "results": results
    }
