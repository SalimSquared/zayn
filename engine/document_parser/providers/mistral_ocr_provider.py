"""Mistral OCR provider for Zayn's Cloud Advanced parser.

This provider intentionally works on explicit page ranges. For long documents,
Zayn sends only the current section PDF to Mistral after the user confirms the
estimated cost.
"""

from __future__ import annotations

import logging
import tempfile
from pathlib import Path
from typing import Any

try:  # PyMuPDF >= 1.24 exposes the top-level ``pymupdf`` module
    import pymupdf
except ImportError:  # older releases only expose the legacy ``fitz`` name
    import fitz as pymupdf

from engine.document_parser.base import (
    PARSER_MISTRAL_OCR,
    ParserError,
    ParserUnavailableError,
)
from engine.document_parser.pymupdf_parser import (
    clean_whitespace,
    detect_language,
    split_into_segments,
)
from engine.document_parser.schemas import BBox, Block, DocumentMeta, Page, ParsedDocument, Segment
from engine.settings.local_settings import get_settings

logger = logging.getLogger("zayn.documents")

DEFAULT_MODEL = "mistral-ocr-latest"
COST_PER_PAGE_USD = 1.0 / 1000.0


def estimate_cost_usd(page_count: int) -> float:
    """Mistral's public OCR estimate is roughly 1000 pages per $1."""
    return round(max(0, int(page_count)) * COST_PER_PAGE_USD, 4)


def _settings() -> dict[str, Any]:
    return get_settings().get("mistral_ocr", {})


def api_key() -> str:
    return str(_settings().get("api_key") or "").strip()


def model_name() -> str:
    return str(_settings().get("model") or DEFAULT_MODEL).strip() or DEFAULT_MODEL


def is_enabled() -> bool:
    return bool(_settings().get("enabled", False))


def sdk_available() -> bool:
    try:
        _mistral_client_class()
    except Exception:
        return False
    return True


def _mistral_client_class():
    """Return the Mistral SDK client class across SDK package layouts."""
    try:
        from mistralai import Mistral

        return Mistral
    except Exception:
        from mistralai.client import Mistral

        return Mistral


def is_configured() -> bool:
    return is_enabled() and bool(api_key()) and sdk_available()


def unavailable_reason() -> str:
    if not is_enabled():
        return "Mistral OCR is disabled in Settings."
    if not api_key():
        return "Mistral OCR API key is missing."
    if not sdk_available():
        return "The mistralai Python package is not installed."
    return ""


def status() -> dict[str, Any]:
    configured = is_configured()
    return {
        "available": configured,
        "configured": configured,
        "enabled": is_enabled(),
        "api_key_configured": bool(api_key()),
        "sdk_available": sdk_available(),
        "model": model_name(),
        "label": "Cloud Advanced · Mistral OCR",
        "reason": "" if configured else unavailable_reason(),
    }


def test_connection() -> dict[str, Any]:
    """Validate Mistral settings without running paid OCR."""
    if not is_enabled():
        return {"status": "error", "available": False, "detail": unavailable_reason()}
    if not api_key():
        return {"status": "error", "available": False, "detail": unavailable_reason()}
    if not sdk_available():
        return {"status": "error", "available": False, "detail": unavailable_reason()}
    try:
        client = _mistral_client_class()(api_key=api_key())
        # Listing models is a lightweight auth check; it does not process OCR pages.
        if hasattr(client, "models"):
            client.models.list()
        return {
            "status": "ok",
            "available": True,
            "model": model_name(),
            "message": "Mistral connection ready. No OCR pages were processed.",
        }
    except Exception as exc:  # noqa: BLE001
        return {
            "status": "error",
            "available": False,
            "detail": f"Mistral connection failed: {type(exc).__name__}: {exc}",
        }


def _page_range(page_count: int, page_start: int | None, page_end: int | None) -> tuple[int, int]:
    start = max(1, int(page_start or 1))
    end = min(page_count, int(page_end or page_count))
    if start > end:
        raise ValueError(f"Invalid page range: {start}-{end}")
    return start, end


def create_page_range_pdf(
    pdf_path: str | Path,
    *,
    page_start: int | None = None,
    page_end: int | None = None,
    crop_margins: dict[str, Any] | None = None,
) -> tuple[Path, int, int, int]:
    """Create a temporary PDF containing only the requested 1-based page range."""
    pdf_path = Path(pdf_path)
    source = pymupdf.open(pdf_path)
    temp_path: Path | None = None
    try:
        start, end = _page_range(source.page_count, page_start, page_end)
        temp = pymupdf.open()
        try:
            temp.insert_pdf(source, from_page=start - 1, to_page=end - 1)
            margins = normalize_crop_margins(crop_margins)
            if any(margins.values()):
                for page in temp:
                    _apply_crop_margins(page, margins)
            handle = tempfile.NamedTemporaryFile(
                suffix=f"__pages_{start}_{end}.pdf",
                prefix="zayn_mistral_ocr_",
                delete=False,
            )
            temp_path = Path(handle.name)
            handle.close()
            temp.save(str(temp_path))
        finally:
            temp.close()
        return temp_path, start, end, source.page_count
    except Exception:
        if temp_path and temp_path.exists():
            temp_path.unlink(missing_ok=True)
        raise
    finally:
        source.close()


def normalize_crop_margins(crop_margins: dict[str, Any] | None) -> dict[str, float]:
    """Return bounded top/bottom/left/right crop percentages."""
    raw = crop_margins or {}
    normalized: dict[str, float] = {}
    for key in ("top", "bottom", "left", "right"):
        try:
            value = float(raw.get(key, 0) or 0)
        except (TypeError, ValueError):
            value = 0.0
        normalized[key] = min(45.0, max(0.0, value))

    if normalized["top"] + normalized["bottom"] > 80:
        scale = 80 / (normalized["top"] + normalized["bottom"])
        normalized["top"] = round(normalized["top"] * scale, 2)
        normalized["bottom"] = round(normalized["bottom"] * scale, 2)
    if normalized["left"] + normalized["right"] > 80:
        scale = 80 / (normalized["left"] + normalized["right"])
        normalized["left"] = round(normalized["left"] * scale, 2)
        normalized["right"] = round(normalized["right"] * scale, 2)
    return normalized


def _apply_crop_margins(page: Any, margins: dict[str, float]) -> None:
    rect = page.rect
    width = float(rect.width)
    height = float(rect.height)
    crop = pymupdf.Rect(
        rect.x0 + width * margins["left"] / 100,
        rect.y0 + height * margins["top"] / 100,
        rect.x1 - width * margins["right"] / 100,
        rect.y1 - height * margins["bottom"] / 100,
    )
    if crop.width > 24 and crop.height > 24:
        page.set_cropbox(crop)


def _ocr_pages(response: dict[str, Any]) -> list[dict[str, Any]]:
    pages = response.get("pages")
    if isinstance(pages, list):
        return [page for page in pages if isinstance(page, dict)]
    document = response.get("document")
    if isinstance(document, dict) and isinstance(document.get("pages"), list):
        return [page for page in document["pages"] if isinstance(page, dict)]
    return []


def _page_markdown(page: dict[str, Any]) -> str:
    for key in ("markdown", "text", "content"):
        value = page.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return ""


def _page_dimensions(page: dict[str, Any]) -> tuple[float, float]:
    dimensions = page.get("dimensions")
    if isinstance(dimensions, dict):
        width = dimensions.get("width") or dimensions.get("w") or 0
        height = dimensions.get("height") or dimensions.get("h") or 0
        try:
            return float(width), float(height)
        except (TypeError, ValueError):
            pass
    return 0.0, 0.0


def _markdown_blocks(markdown: str) -> list[tuple[str, str]]:
    """Split OCR markdown into readable Zayn blocks.

    Tables are kept intact so they remain useful as Markdown instead of being
    chopped into broken sentence fragments.
    """
    blocks: list[tuple[str, str]] = []
    current: list[str] = []

    def flush() -> None:
        if not current:
            return
        text = "\n".join(current).strip()
        current.clear()
        if not text:
            return
        lines = [line.strip() for line in text.splitlines() if line.strip()]
        is_table = any(line.startswith("|") and line.endswith("|") for line in lines) and any(
            "---" in line for line in lines
        )
        if is_table:
            blocks.append(("table", text))
        elif lines and lines[0].startswith("#"):
            blocks.append(("heading", clean_whitespace(lines[0].lstrip("#").strip())))
            remainder = "\n".join(lines[1:]).strip()
            if remainder:
                blocks.append(("text", clean_whitespace(remainder)))
        else:
            blocks.append(("text", clean_whitespace(text)))

    for line in markdown.splitlines():
        if line.strip():
            current.append(line.rstrip())
        else:
            flush()
    flush()
    return blocks


def mistral_response_to_zayn_json(
    response: dict[str, Any],
    *,
    source_path: str | Path,
    title: str,
    original_page_start: int,
    original_page_end: int,
    original_page_count: int,
    model: str,
    crop_margins: dict[str, float] | None = None,
) -> dict:
    """Convert Mistral OCR markdown pages into Zayn's canonical schema."""
    pages: list[Page] = []
    segments: list[Segment] = []
    response_pages = _ocr_pages(response)

    for local_index, page in enumerate(response_pages):
        page_number = original_page_start + local_index
        width, height = _page_dimensions(page)
        markdown = _page_markdown(page)
        blocks: list[Block] = []
        for block_index, (block_type, block_text) in enumerate(_markdown_blocks(markdown), start=1):
            if not block_text:
                continue
            block_id = f"p{page_number}_b{block_index}"
            blocks.append(
                Block(
                    id=block_id,
                    page_number=page_number,
                    block_index=block_index,
                    block_type=block_type,
                    text=block_text,
                    bbox=BBox(x0=0, y0=0, x1=round(width, 2), y1=round(height, 2)),
                    reading_order=block_index,
                )
            )
            split_source = [block_text] if block_type == "table" else split_into_segments(block_text)
            for segment_index, text in enumerate(split_source, start=1):
                clean = clean_whitespace(text)
                if not clean:
                    continue
                segments.append(
                    Segment(
                        id=f"{block_id}_s{segment_index}",
                        page_number=page_number,
                        block_id=block_id,
                        segment_index=segment_index,
                        original_text=clean,
                        display_text=clean,
                        clean_tts_text=clean,
                        language=detect_language(clean),
                    )
                )
        pages.append(
            Page(
                page_number=page_number,
                width=round(width, 2),
                height=round(height, 2),
                blocks=blocks,
            )
        )

    document = DocumentMeta(
        source_path=str(source_path),
        title=title,
        parser=PARSER_MISTRAL_OCR,
        page_count=original_page_count,
    )
    parsed = ParsedDocument(document=document, pages=pages, segments=segments).to_dict()
    processed_pages = max(0, original_page_end - original_page_start + 1)
    parsed["document"]["provider"] = PARSER_MISTRAL_OCR
    parsed["document"]["model"] = model
    parsed["document"]["page_start"] = original_page_start
    parsed["document"]["page_end"] = original_page_end
    parsed["document"]["pages_processed"] = processed_pages
    parsed["document"]["estimated_cost_usd"] = estimate_cost_usd(processed_pages)
    if crop_margins:
        parsed["document"]["ocr_crop_margins"] = crop_margins
    return parsed


def parse_pdf_to_document_json_mistral(
    pdf_path: str | Path,
    page_start: int | None = None,
    page_end: int | None = None,
    crop_margins: dict[str, Any] | None = None,
) -> dict:
    """Run Mistral OCR on an explicit PDF page range and return Zayn JSON."""
    if not is_configured():
        raise ParserUnavailableError(unavailable_reason())

    try:
        client_class = _mistral_client_class()
    except Exception as exc:  # noqa: BLE001
        raise ParserUnavailableError("The mistralai Python package is not installed or is incomplete.") from exc

    pdf_path = Path(pdf_path)
    normalized_margins = normalize_crop_margins(crop_margins)
    temp_pdf, start, end, original_page_count = create_page_range_pdf(
        pdf_path,
        page_start=page_start,
        page_end=page_end,
        crop_margins=normalized_margins,
    )
    uploaded_id: str | None = None
    try:
        client = client_class(api_key=api_key())
        uploaded = client.files.upload(
            file={"file_name": temp_pdf.name, "content": temp_pdf.read_bytes()},
            purpose="ocr",
        )
        uploaded_id = getattr(uploaded, "id", None)
        signed_url = client.files.get_signed_url(file_id=uploaded_id)
        document_url = getattr(signed_url, "url", None)
        if not document_url:
            raise ParserError("Mistral did not return a signed document URL.")

        ocr = client.ocr.process(
            model=model_name(),
            document={"type": "document_url", "document_url": document_url},
        )
        response = ocr.model_dump() if hasattr(ocr, "model_dump") else dict(ocr)
        return mistral_response_to_zayn_json(
            response,
            source_path=pdf_path,
            title=pdf_path.stem,
            original_page_start=start,
            original_page_end=end,
            original_page_count=original_page_count,
            model=model_name(),
            crop_margins=normalized_margins,
        )
    except ParserUnavailableError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise ParserError(f"Mistral OCR failed: {type(exc).__name__}: {exc}") from exc
    finally:
        try:
            if uploaded_id:
                client.files.delete(file_id=uploaded_id)  # type: ignore[name-defined]
        except Exception:
            logger.debug("Could not delete temporary Mistral upload", exc_info=True)
        temp_pdf.unlink(missing_ok=True)
