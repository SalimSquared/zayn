"""Typed structures for the KalamReader document parsing pipeline.

These dataclasses mirror the non-negotiable KalamReader structure:

    document -> pages -> blocks -> segments

They are intentionally lightweight (Phase 0). They are not database models;
``engine/db/`` will define persistence later. ``ParsedDocument.to_dict()``
produces the JSON shape consumed by the rest of the pipeline.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass


@dataclass
class BBox:
    """Block bounding box in PDF points (origin = top-left)."""

    x0: float
    y0: float
    x1: float
    y1: float


@dataclass
class Block:
    """A text block on a page, with its position preserved."""

    id: str
    page_number: int
    block_index: int
    block_type: str
    text: str
    bbox: BBox
    reading_order: int


@dataclass
class Page:
    """A single page and its ordered blocks."""

    page_number: int
    width: float
    height: float
    blocks: list[Block]


@dataclass
class Segment:
    """A sentence-like reading unit.

    ``original_text``, ``display_text`` and ``clean_tts_text`` are stored
    separately on purpose: later phases edit the display and TTS variants
    without ever destroying the original extracted text.
    """

    id: str
    page_number: int
    block_id: str
    segment_index: int
    original_text: str
    display_text: str
    clean_tts_text: str
    language: str
    # Set by the filter engine (engine/filters/). Fresh parser output is
    # unfiltered: every segment starts visible.
    is_skipped: bool = False
    skip_reason: str | None = None


@dataclass
class DocumentMeta:
    """Top-level metadata about the parsed document."""

    source_path: str
    title: str
    parser: str
    page_count: int


@dataclass
class ParsedDocument:
    """A fully parsed document: metadata, pages/blocks, and segments."""

    document: DocumentMeta
    pages: list[Page]
    segments: list[Segment]

    def to_dict(self) -> dict:
        """Serialize to the canonical KalamReader parse JSON shape."""
        return {
            "document": asdict(self.document),
            "pages": [asdict(page) for page in self.pages],
            "segments": [asdict(segment) for segment in self.segments],
        }
