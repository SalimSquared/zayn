"""Phase 0 Spike C — PDF extraction into structured JSON using PyMuPDF.

Given a PDF, this produces the canonical Zayn structure:

    document -> pages -> blocks -> segments

It deliberately does NOT flatten the PDF into one giant string. It is the
fast-path digital-PDF parser only — no OCR, no Docling, no Marker/Surya, no
header/footer detection, no margin filtering, no table detection.

Run from the repo root:

    python3.11 -m engine.document_parser.pymupdf_parser path/to/file.pdf
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

try:  # PyMuPDF >= 1.24 exposes the top-level ``pymupdf`` module
    import pymupdf
except ImportError:  # older releases only expose the legacy ``fitz`` name
    import fitz as pymupdf

from .schemas import BBox, Block, DocumentMeta, Page, ParsedDocument, Segment
from engine.paths import REPO_ROOT, DATA_DIR

EXTRACTED_JSON_DIR = DATA_DIR / "documents" / "extracted_json"

# Sentence-like delimiters: Latin (. ! ?) plus Arabic (؛ semicolon, ؟ question).
_SEGMENT_RE = re.compile(r"[^.!?؛؟]+[.!?؛؟]*")

# Common Arabic-script Unicode ranges, used only for a minimal language tag:
# Arabic, Arabic Supplement, Arabic Extended-A, Presentation Forms A and B.
_ARABIC_RE = re.compile(
    "[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]")

# PyMuPDF block-type codes returned by ``page.get_text("blocks")``.
_TEXT_BLOCK = 0  # 1 would be an image block


def clean_whitespace(text: str) -> str:
    """Collapse all runs of whitespace (incl. newlines) into single spaces."""
    return " ".join(text.split())

def _normalize_arabic_display(text: str) -> str:
    """Reverse isolated Arabic runs if they were extracted in visual order.
    
    PyMuPDF often extracts unshaped Arabic text from PDFs in reverse (visual) order.
    This conservative helper detects runs of Arabic characters (including spaces
    between them) and reverses them, while leaving Latin text and numbers untouched.
    """
    if not _ARABIC_RE.search(text):
        return text
    
    # Split text into Arabic runs (including spaces between Arabic words) and non-Arabic.
    import re
    # Match sequences of Arabic characters and spaces/punctuation within them.
    # A run starts with an Arabic char, can contain spaces/punctuation, and must end with an Arabic char.
    parts = re.split(r'([\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+(?:[\s.,،؛؟]+[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+)*)', text)
    for i in range(1, len(parts), 2):
        parts[i] = parts[i][::-1]
    return "".join(parts)


def split_into_segments(text: str) -> list[str]:
    """Split block text into sentence-like segments.

    Intentionally simple for Phase 0: split on basic Latin/Arabic sentence
    punctuation, keep the delimiter attached, drop empty pieces. No
    abbreviation handling, no length capping yet.
    """
    text = clean_whitespace(text)
    if not text:
        return []
    return [part.strip() for part in _SEGMENT_RE.findall(text) if part.strip()]


def detect_language(text: str) -> str:
    """Minimal language tag: ``arabic`` if Arabic script is present, else
    ``unknown``. Real language detection is a later phase."""
    return "arabic" if _ARABIC_RE.search(text) else "unknown"


def pdf_page_count(pdf_path: str | Path) -> int:
    """Return page count quickly without extracting document text."""
    pdf_path = Path(pdf_path)
    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF not found: {pdf_path}")
    doc = pymupdf.open(pdf_path)
    try:
        return int(doc.page_count)
    finally:
        doc.close()


def parse_pdf_to_document_json(
    pdf_path: str | Path,
    page_start: int | None = None,
    page_end: int | None = None,
) -> dict:
    """Parse a PDF into the canonical document/pages/blocks/segments dict."""
    pdf_path = Path(pdf_path)
    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF not found: {pdf_path}")

    doc = pymupdf.open(pdf_path)
    try:
        start = max(1, int(page_start or 1))
        end = min(doc.page_count, int(page_end or doc.page_count))
        if start > end:
            raise ValueError(f"Invalid page range: {start}-{end}")
        pages: list[Page] = []
        segments: list[Segment] = []

        for page_index in range(start - 1, end):
            page = doc[page_index]
            page_number = page_index + 1
            rect = page.rect
            blocks: list[Block] = []
            block_index = 0

            # sort=True orders blocks top-to-bottom, left-to-right.
            for raw in page.get_text("blocks", sort=True):
                x0, y0, x1, y1, raw_text, _block_no, block_type = raw
                if block_type != _TEXT_BLOCK:
                    continue
                text = clean_whitespace(raw_text)
                if not text:
                    continue

                block_index += 1
                block_id = f"p{page_number}_b{block_index}"
                blocks.append(Block(
                    id=block_id,
                    page_number=page_number,
                    block_index=block_index,
                    block_type="text",
                    text=text,
                    bbox=BBox(x0=round(x0, 2), y0=round(y0, 2),
                              x1=round(x1, 2), y1=round(y1, 2)),
                    reading_order=block_index,
                ))

                for seg_index, seg_text in enumerate(
                        split_into_segments(text), start=1):
                    
                    # Normalize reversed Arabic runs safely
                    display_text = _normalize_arabic_display(seg_text)

                    segments.append(Segment(
                        id=f"{block_id}_s{seg_index}",
                        page_number=page_number,
                        block_id=block_id,
                        segment_index=seg_index,
                        original_text=seg_text,
                        display_text=display_text,
                        clean_tts_text=display_text,
                        language=detect_language(display_text),
                    ))

            pages.append(Page(
                page_number=page_number,
                width=round(rect.width, 2),
                height=round(rect.height, 2),
                blocks=blocks,
            ))

        meta_title = ((doc.metadata or {}).get("title") or "").strip()
        document = DocumentMeta(
            source_path=str(pdf_path),
            title=meta_title or pdf_path.stem,
            parser="pymupdf",
            page_count=doc.page_count,
        )
    finally:
        doc.close()

    return ParsedDocument(document=document, pages=pages,
                          segments=segments).to_dict()


def write_document_json(parsed: dict, pdf_path: str | Path) -> Path:
    """Write the parse result to data/documents/extracted_json/ as UTF-8 JSON."""
    pdf_path = Path(pdf_path)
    EXTRACTED_JSON_DIR.mkdir(parents=True, exist_ok=True)
    out_path = EXTRACTED_JSON_DIR / f"{pdf_path.stem}__pymupdf.json"
    out_path.write_text(
        json.dumps(parsed, ensure_ascii=False, indent=2), encoding="utf-8")
    return out_path


def _display_path(path: Path) -> str:
    """Path relative to the repo root when possible, for tidy printing."""
    try:
        return str(path.resolve().relative_to(REPO_ROOT.resolve()))
    except ValueError:
        return str(path)


def main(argv: list[str] | None = None) -> int:
    arg_parser = argparse.ArgumentParser(
        description="Parse a PDF into structured Zayn JSON "
                    "(pages -> blocks -> segments) using PyMuPDF.")
    arg_parser.add_argument("pdf_path", help="Path to the PDF file to parse.")
    args = arg_parser.parse_args(argv)

    pdf_path = Path(args.pdf_path)
    try:
        parsed = parse_pdf_to_document_json(pdf_path)
    except Exception as exc:  # noqa: BLE001 - report cleanly, do not traceback-spam
        print(f"ERROR: failed to parse {pdf_path}: "
              f"{type(exc).__name__}: {exc}")
        return 1

    out_path = write_document_json(parsed, pdf_path)

    block_count = sum(len(page["blocks"]) for page in parsed["pages"])
    segments = parsed["segments"]

    print(f"Parsed: {pdf_path}")
    print(f"Output JSON: {_display_path(out_path)}")
    print()
    print("Summary:")
    print(f"  pages    : {parsed['document']['page_count']}")
    print(f"  blocks   : {block_count}")
    print(f"  segments : {len(segments)}")
    print()
    print("First segments:")
    if not segments:
        print("  (none)")
    for segment in segments[:5]:
        preview = segment["display_text"]
        if len(preview) > 80:
            preview = preview[:77] + "..."
        print(f"  [{segment['id']}] ({segment['language']}) {preview}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
