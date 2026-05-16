"""Docling parser adapter for Zayn.

Docling (https://github.com/docling-project/docling, MIT-licensed — chosen over
GPL tools like Marker/Surya) is a layout-aware document parser. It is an
*optional* backend: Zayn runs fine on PyMuPDF alone, and this module degrades
gracefully when Docling is not installed or not usable in the current
environment.

This adapter converts Docling's ``DoclingDocument`` into Zayn's canonical
``document -> pages -> blocks -> segments`` shape, so the rest of the pipeline
(filters, TTS, audit) does not care which parser produced the document.
"""

from __future__ import annotations

import functools
from pathlib import Path

from .base import ParserError
from .pymupdf_parser import (
    clean_whitespace,
    detect_language,
    split_into_segments,
)
from .schemas import BBox, Block, DocumentMeta, Page, ParsedDocument, Segment

# Docling block label -> Zayn block_type. Conservative: anything unmapped
# becomes "text". (Zayn block types include body_text / heading / header /
# footer / footnote / figure_caption / formula / table — see docs/03.)
_LABEL_TO_BLOCK_TYPE = {
    "text": "text",
    "paragraph": "text",
    "list_item": "text",
    "code": "text",
    "section_header": "heading",
    "title": "heading",
    "page_header": "header",
    "page_footer": "footer",
    "footnote": "footnote",
    "caption": "figure_caption",
    "formula": "formula",
}

# Labels that carry no readable prose — skipped when building text blocks.
_SKIP_LABELS = {"picture", "image", "table"}


def _label_str(text_item: object) -> str:
    """Return a Docling item's label as a lowercase string."""
    label = getattr(text_item, "label", None)
    if label is None:
        return ""
    value = getattr(label, "value", None)
    return str(value if value is not None else label).lower()


@functools.lru_cache(maxsize=1)
def _availability() -> tuple[bool, str]:
    """Return ``(available, reason)``. Cached — the import probe is not free.

    Docling's standard PDF pipeline imports ``torchvision``; we probe it as a
    lightweight compatibility check. Docling and Chatterbox-TTS currently pin
    conflicting ``torch`` versions, so in an environment set up for TTS,
    Docling is reported unavailable rather than failing mid-conversion.
    """
    try:
        from docling.document_converter import DocumentConverter  # noqa: F401
        import torchvision  # noqa: F401 - required by Docling's PDF pipeline
    except Exception as exc:  # noqa: BLE001 - any failure means "unavailable"
        return (
            False,
            f"The Docling parser is not usable in this environment "
            f"({type(exc).__name__}: {exc}). Docling and Chatterbox-TTS pin "
            f"conflicting torch versions; install Docling in a separate / "
            f"isolated Python environment to enable the advanced parser. "
            f"Zayn keeps working with the PyMuPDF parser.",
        )
    return (True, "")


def is_docling_available() -> bool:
    """True if the Docling backend can be imported and used here."""
    return _availability()[0]


def unavailable_reason() -> str:
    """Human-readable explanation of why Docling is unavailable (else '')."""
    return _availability()[1]


def _convert_bbox(bbox: object, page_height: float) -> BBox:
    """Convert a Docling bounding box to a top-left-origin Zayn ``BBox``."""
    if bbox is None:
        return BBox(x0=0.0, y0=0.0, x1=0.0, y1=0.0)
    try:
        # Docling bboxes may use a bottom-left origin; normalize to top-left
        # (Zayn / PyMuPDF convention: origin top-left, y increases downward).
        origin = getattr(bbox, "coord_origin", None)
        if origin is not None and str(origin).upper().endswith("BOTTOMLEFT") \
                and page_height > 0 and hasattr(bbox, "to_top_left_origin"):
            bbox = bbox.to_top_left_origin(page_height)
        return BBox(
            x0=round(float(bbox.l), 2),
            y0=round(float(bbox.t), 2),
            x1=round(float(bbox.r), 2),
            y1=round(float(bbox.b), 2),
        )
    except Exception:  # noqa: BLE001 - bbox is best-effort layout metadata
        return BBox(x0=0.0, y0=0.0, x1=0.0, y1=0.0)


def parse_pdf_to_document_json_docling(pdf_path: str | Path) -> dict:
    """Parse a PDF with Docling into the canonical Zayn document JSON.

    Raises ``ParserError`` if Docling is unavailable or the conversion fails;
    callers (the parser registry) keep PyMuPDF working regardless.
    """
    pdf_path = Path(pdf_path)
    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF not found: {pdf_path}")

    available, reason = _availability()
    if not available:
        raise ParserError(reason)

    try:
        from docling.document_converter import DocumentConverter

        result = DocumentConverter().convert(str(pdf_path))
        doc = result.document
    except Exception as exc:  # noqa: BLE001 - report cleanly
        raise ParserError(
            f"Docling failed to parse the PDF "
            f"({type(exc).__name__}: {exc}).") from exc

    # Page sizes, keyed by 1-based page number.
    page_sizes: dict[int, tuple[float, float]] = {}
    for page_no, page_item in (getattr(doc, "pages", None) or {}).items():
        size = getattr(page_item, "size", None)
        width = float(getattr(size, "width", 0.0) or 0.0)
        height = float(getattr(size, "height", 0.0) or 0.0)
        page_sizes[int(page_no)] = (width, height)

    # Build text blocks per page from Docling's text items.
    blocks_by_page: dict[int, list[Block]] = {}
    for text_item in (getattr(doc, "texts", None) or []):
        if _label_str(text_item) in _SKIP_LABELS:
            continue
        text = clean_whitespace(getattr(text_item, "text", "") or "")
        if not text:
            continue
        block_type = _LABEL_TO_BLOCK_TYPE.get(_label_str(text_item), "text")
        for prov in (getattr(text_item, "prov", None) or []):
            page_no = int(getattr(prov, "page_no", 0) or 0)
            if page_no <= 0:
                continue
            page_blocks = blocks_by_page.setdefault(page_no, [])
            index = len(page_blocks) + 1
            block_id = f"p{page_no}_b{index}"
            page_height = page_sizes.get(page_no, (0.0, 0.0))[1]
            page_blocks.append(Block(
                id=block_id,
                page_number=page_no,
                block_index=index,
                block_type=block_type,
                text=text,
                bbox=_convert_bbox(getattr(prov, "bbox", None), page_height),
                reading_order=index,
            ))

    # Assemble pages + segments.
    pages: list[Page] = []
    segments: list[Segment] = []
    for page_no in sorted(set(page_sizes) | set(blocks_by_page)):
        width, height = page_sizes.get(page_no, (0.0, 0.0))
        page_blocks = blocks_by_page.get(page_no, [])
        for block in page_blocks:
            for seg_index, seg_text in enumerate(
                    split_into_segments(block.text), start=1):
                segments.append(Segment(
                    id=f"{block.id}_s{seg_index}",
                    page_number=page_no,
                    block_id=block.id,
                    segment_index=seg_index,
                    original_text=seg_text,
                    display_text=seg_text,
                    clean_tts_text=seg_text,
                    language=detect_language(seg_text),
                ))
        pages.append(Page(
            page_number=page_no,
            width=round(width, 2),
            height=round(height, 2),
            blocks=page_blocks,
        ))

    title = (str(getattr(doc, "name", "") or "")).strip() or pdf_path.stem
    document = DocumentMeta(
        source_path=str(pdf_path),
        title=title,
        parser="docling",
        page_count=len(pages),
    )
    return ParsedDocument(document=document, pages=pages,
                          segments=segments).to_dict()
