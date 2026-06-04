"""Parse pasted text into Zayn's canonical document JSON shape."""

from __future__ import annotations

import re
from html import unescape
from pathlib import Path

from .pymupdf_parser import clean_whitespace, detect_language, split_into_segments
from .schemas import BBox, Block, DocumentMeta, Page, ParsedDocument, Segment

DEFAULT_TEXT_PAGE_CHAR_TARGET = 3800
MAX_TEXT_IMPORT_CHARS = 1_500_000
_HEADING_RE = re.compile(r"^\s{0,3}#{1,6}\s+")
_BULLET_RE = re.compile(r"^\s*(?:[-*+•‣▪–—]|→|⇒|➜|➔|➡)\s+")
_ORDERED_RE = re.compile(r"^\s*(?:\d+|[A-Za-z])[\.)]\s+")
_TABLE_SEPARATOR_RE = re.compile(r"^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$")
_RULE_RE = re.compile(r"^\s*(?:[-*_]\s*){3,}$")


def normalize_pasted_text(text: str) -> str:
    """Normalize user-pasted text without flattening paragraph structure."""
    text = (text or "").replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace("\x00", "")
    lines = [line.rstrip() for line in text.split("\n")]
    normalized = "\n".join(lines).strip()
    return re.sub(r"\n{4,}", "\n\n\n", normalized)


def title_from_text(text: str, fallback: str = "Pasted Text") -> str:
    for line in normalize_pasted_text(text).splitlines():
        clean = clean_whitespace(_clean_markup_line(line)[0])
        if clean:
            return clean[:90]
    return fallback


def _strip_inline_markup(text: str) -> str:
    """Turn common Markdown/chat markup into readable prose."""
    text = unescape(text)
    text = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"`([^`]+)`", r"\1", text)
    text = re.sub(r"(\*\*|__)(.*?)\1", r"\2", text)
    text = re.sub(r"(?<!\w)(\*|_)([^*_]+?)\1(?!\w)", r"\2", text)
    text = re.sub(r"~~(.*?)~~", r"\1", text)
    # Inline hashtags copied from generated text should read as words, not
    # "hashtag X". Keep numbers like #3 intact only when they are meaningful.
    text = re.sub(r"(?<!\w)#([A-Za-z][\w-]*)", r"\1", text)
    text = re.sub(r"\s*(?:→|⇒|➜|➔|➡)\s*", " - ", text)
    return clean_whitespace(text)


def _clean_table_line(line: str) -> str:
    cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
    cells = [_strip_inline_markup(cell) for cell in cells if cell.strip()]
    return " - ".join(cell for cell in cells if cell)


def _clean_markup_line(line: str) -> tuple[str, bool]:
    """Return (clean line, should_stand_alone_as_block)."""
    raw = line.strip()
    if not raw or _RULE_RE.match(raw) or _TABLE_SEPARATOR_RE.match(raw):
        return "", True

    standalone = False
    if raw.startswith("```") or raw.startswith("~~~"):
        return "", True

    raw = re.sub(r"^\s{0,3}>\s?", "", raw)
    if _HEADING_RE.match(raw):
        raw = _HEADING_RE.sub("", raw)
        standalone = True

    if "|" in raw and raw.count("|") >= 2:
        table = _clean_table_line(raw)
        if table:
            return table, True

    if _BULLET_RE.match(raw):
        raw = _BULLET_RE.sub("", raw)
        standalone = True
    elif _ORDERED_RE.match(raw):
        raw = _ORDERED_RE.sub("", raw)
        standalone = True

    return _strip_inline_markup(raw), standalone


def _paragraphs(text: str) -> list[str]:
    paragraphs: list[str] = []
    current: list[str] = []

    def flush_current() -> None:
        if not current:
            return
        clean = clean_whitespace(" ".join(current))
        if clean:
            paragraphs.append(clean)
        current.clear()

    for line in normalize_pasted_text(text).splitlines():
        if not line.strip():
            flush_current()
            continue
        clean, standalone = _clean_markup_line(line)
        if not clean:
            if standalone:
                flush_current()
            continue
        if standalone:
            flush_current()
            paragraphs.append(clean)
        else:
            current.append(clean)
    flush_current()
    return paragraphs


def parse_text_to_document_json(
    text: str,
    *,
    title: str = "Pasted Text",
    source_path: str | Path = "",
    page_char_target: int = DEFAULT_TEXT_PAGE_CHAR_TARGET,
) -> dict:
    normalized = normalize_pasted_text(text)
    if not normalized:
        raise ValueError("Pasted text is empty.")
    if len(normalized) > MAX_TEXT_IMPORT_CHARS:
        raise ValueError(
            f"Pasted text is too long ({len(normalized):,} characters). "
            f"Limit is {MAX_TEXT_IMPORT_CHARS:,} characters for this import path."
        )

    paragraphs = _paragraphs(normalized)
    if not paragraphs:
        raise ValueError("Pasted text does not contain readable paragraphs.")

    pages: list[Page] = []
    segments: list[Segment] = []
    current_blocks: list[Block] = []
    current_chars = 0
    page_number = 1
    block_index = 0
    page_width = 612.0
    page_height = 792.0

    def flush_page() -> None:
        nonlocal current_blocks, current_chars, page_number, block_index
        if not current_blocks:
            return
        pages.append(Page(
            page_number=page_number,
            width=page_width,
            height=page_height,
            blocks=current_blocks,
        ))
        page_number += 1
        block_index = 0
        current_chars = 0
        current_blocks = []

    for paragraph in paragraphs:
        if current_blocks and current_chars + len(paragraph) > page_char_target:
            flush_page()

        block_index += 1
        block_id = f"p{page_number:03d}_b{block_index:03d}"
        y0 = 72.0 + (block_index - 1) * 36.0
        block = Block(
            id=block_id,
            page_number=page_number,
            block_index=block_index,
            block_type="text",
            text=paragraph,
            bbox=BBox(x0=72.0, y0=y0, x1=540.0, y1=min(page_height - 72.0, y0 + 24.0)),
            reading_order=block_index,
        )
        current_blocks.append(block)
        for segment_index, segment_text in enumerate(split_into_segments(paragraph), start=1):
            clean = clean_whitespace(segment_text)
            if not clean:
                continue
            segments.append(Segment(
                id=f"{block_id}_s{segment_index:03d}",
                page_number=page_number,
                block_id=block_id,
                segment_index=segment_index,
                original_text=clean,
                display_text=clean,
                clean_tts_text=clean,
                language=detect_language(clean),
            ))
        current_chars += len(paragraph)

    flush_page()

    parsed = ParsedDocument(
        document=DocumentMeta(
            source_path=str(source_path),
            title=title,
            parser="pasted_text",
            page_count=len(pages),
        ),
        pages=pages,
        segments=segments,
    ).to_dict()
    parsed["document"]["source_kind"] = "text"
    parsed["document"]["character_count"] = len(normalized)
    return parsed
