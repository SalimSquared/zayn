"""Parser registry — dispatch PDF parsing to a chosen backend.

The single entry point ``parse_pdf(pdf_path, parser=...)`` lets the rest of
Zayn request a parser by name and always receive the canonical document JSON
shape (see ``base.py``). PyMuPDF stays the fast default; Docling is optional.
"""

from __future__ import annotations

import logging
from pathlib import Path

from . import docling_parser
from .base import (
    PARSER_AUTO,
    PARSER_DOCLING,
    PARSER_MISTRAL_OCR,
    PARSER_PYMUPDF,
    VALID_PARSERS,
    ParserError,
    ParserUnavailableError,
)
from .providers import mistral_ocr_provider
from .pymupdf_parser import parse_pdf_to_document_json

logger = logging.getLogger("zayn.documents")

# "auto" escalates to Docling when PyMuPDF extracts fewer characters per page
# than this — a simple "this PDF looks hard" signal.
_AUTO_SPARSE_CHARS_PER_PAGE = 90


def _looks_sparse(parsed: dict) -> bool:
    """True if a parse result has suspiciously little text (likely complex)."""
    pages = parsed.get("pages", [])
    if not pages:
        return True
    total_chars = sum(
        len(block.get("text", ""))
        for page in pages
        for block in page.get("blocks", [])
    )
    return (total_chars / len(pages)) < _AUTO_SPARSE_CHARS_PER_PAGE


def parse_pdf(
    pdf_path: str | Path,
    parser: str = PARSER_PYMUPDF,
    page_start: int | None = None,
    page_end: int | None = None,
    crop_margins: dict | None = None,
) -> dict:
    """Parse a PDF with the chosen backend.

    ``parser`` is one of ``pymupdf`` (default), ``docling``,
    ``mistral_ocr``, or ``auto``.
    Returns the canonical Zayn document JSON. Raises ``ParserError`` (or
    ``ParserUnavailableError``) on an unknown/unavailable parser or a failure.
    """
    if parser not in VALID_PARSERS:
        raise ParserError(
            f"Unknown parser '{parser}'. Valid parsers: "
            f"{', '.join(VALID_PARSERS)}.")
    pdf_path = Path(pdf_path)

    if parser == PARSER_PYMUPDF:
        return parse_pdf_to_document_json(pdf_path, page_start=page_start, page_end=page_end)

    if parser == PARSER_DOCLING:
        if not docling_parser.is_docling_available():
            raise ParserUnavailableError(docling_parser.unavailable_reason())
        return docling_parser.parse_pdf_to_document_json_docling(
            pdf_path,
            page_start=page_start,
            page_end=page_end,
        )

    if parser == PARSER_MISTRAL_OCR:
        if not mistral_ocr_provider.is_configured():
            raise ParserUnavailableError(mistral_ocr_provider.unavailable_reason())
        return mistral_ocr_provider.parse_pdf_to_document_json_mistral(
            pdf_path,
            page_start=page_start,
            page_end=page_end,
            crop_margins=crop_margins,
        )

    # auto: fast PyMuPDF first; escalate to Docling only if the result looks
    # sparse (likely scanned / complex layout) AND Docling is available.
    result = parse_pdf_to_document_json(pdf_path, page_start=page_start, page_end=page_end)
    if _looks_sparse(result) and docling_parser.is_docling_available():
        logger.info(
            "auto parser: PyMuPDF result looks sparse — retrying with Docling")
        try:
            return docling_parser.parse_pdf_to_document_json_docling(
                pdf_path,
                page_start=page_start,
                page_end=page_end,
            )
        except ParserError as exc:
            logger.warning(
                "auto parser: Docling failed (%s) — keeping PyMuPDF result",
                exc)
    return result


def parser_status() -> dict:
    """Report which parser backends are usable (for diagnostics / the API)."""
    return {
        PARSER_PYMUPDF: True,
        PARSER_DOCLING: docling_parser.is_docling_available(),
        PARSER_MISTRAL_OCR: mistral_ocr_provider.is_configured(),
        PARSER_AUTO: True,
    }
