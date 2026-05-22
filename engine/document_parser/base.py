"""Shared parser interface for Zayn document parsing.

Zayn supports multiple PDF parser backends behind one small interface. Every
parser returns the same canonical structured shape — the non-negotiable Zayn
document model:

    {
      "document": {"source_path", "title", "parser", "page_count"},
      "pages":    [ {page_number, width, height, blocks: [...]} ],
      "segments": [ {id, page_number, block_id, segment_index,
                     original_text, display_text, clean_tts_text,
                     language, is_skipped, skip_reason} ],
    }

Parser backends:

  - ``pymupdf`` — the fast default for clean, selectable-text PDFs.
  - ``docling`` — an advanced layout-aware parser for complex PDFs (multi-column,
    tables, scanned-ish layouts). Optional; only used when installed.
  - ``mistral_ocr`` — optional paid cloud OCR for complex scanned / layout-heavy
    PDFs. It is only run after an explicit cost confirmation.
  - ``auto``   — simple routing: PyMuPDF first, escalate to Docling if the
    PyMuPDF result looks sparse and Docling is available.

The interface is deliberately future-ready: an OCR or VLM backend, or an
isolated Marker/Surya adapter, can be added the same way later.
"""

from __future__ import annotations

# Parser names accepted across the engine and the API.
PARSER_PYMUPDF = "pymupdf"
PARSER_DOCLING = "docling"
PARSER_MISTRAL_OCR = "mistral_ocr"
PARSER_AUTO = "auto"
VALID_PARSERS: tuple[str, ...] = (
    PARSER_PYMUPDF,
    PARSER_DOCLING,
    PARSER_MISTRAL_OCR,
    PARSER_AUTO,
)


class ParserError(Exception):
    """A parser failed to extract a document."""


class ParserUnavailableError(ParserError):
    """A requested parser backend is not installed or not usable here."""
