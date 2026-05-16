"""Layout-level (block) filters for KalamReader.

Decides which *blocks* to skip — and therefore which segments to skip — based
on page geometry:

  * Reading Area crop: ignore blocks that fall outside a user-defined readable
    rectangle (top/bottom/left/right margin percentages).
  * Page numbers: ignore short, mostly-numeric blocks near a page edge.
  * Repeated headers/footers: ignore edge blocks whose text repeats across
    multiple pages.

Coordinate assumptions (PyMuPDF): origin is top-left, y increases downward,
page dimensions and bounding boxes are in PDF points.

TODO: rotated pages are not handled — block bboxes are assumed axis-aligned to
an un-rotated page. Add rotation-aware geometry in a later phase.
"""

from __future__ import annotations

import re

_DIGIT_RE = re.compile(r"\d")
_ROMAN_RE = re.compile(r"^[ivxlcdm]+$", re.IGNORECASE)
_PAGE_WORD_RE = re.compile(r"\b(?:page|pg|p)\b", re.IGNORECASE)
# Keep digits, Latin letters, and Arabic script when normalizing edge text.
_NORMALIZE_STRIP_RE = re.compile(r"[^0-9A-Za-z؀-ۿ]+")

# Fraction of page height treated as the top / bottom edge band.
_EDGE_BAND = 0.12


def _overlap_ratio(bbox: dict, rect: tuple[float, float, float, float]) -> float:
    """Fraction of ``bbox``'s area that lies inside ``rect`` (left,top,right,bot)."""
    bx0, by0, bx1, by1 = bbox["x0"], bbox["y0"], bbox["x1"], bbox["y1"]
    left, top, right, bottom = rect
    block_area = max(0.0, bx1 - bx0) * max(0.0, by1 - by0)
    if block_area <= 0:
        return 1.0  # a zero-area block carries no position signal — keep it
    overlap_w = max(0.0, min(bx1, right) - max(bx0, left))
    overlap_h = max(0.0, min(by1, bottom) - max(by0, top))
    return (overlap_w * overlap_h) / block_area


def looks_like_page_number(text: str) -> bool:
    """True if ``text`` reads like a page number (e.g. '12', 'xiv', 'Page 3')."""
    stripped = text.strip()
    if not stripped or len(stripped) > 15:
        return False
    core = _PAGE_WORD_RE.sub(" ", stripped)
    core = re.sub(r"[\s\-–—.·]+", "", core)
    if not core:
        return False
    return core.isdigit() or bool(_ROMAN_RE.match(core))


def normalize_edge_text(text: str) -> str:
    """Normalize edge-block text for repeated header/footer comparison.

    Lowercased, digits removed (so 'Page 1' / 'Page 2' match), and reduced to
    alphanumeric + Arabic runs separated by single spaces.
    """
    lowered = _DIGIT_RE.sub("", text.lower())
    return " ".join(_NORMALIZE_STRIP_RE.sub(" ", lowered).split())


def _block_center_y(bbox: dict) -> float:
    return (bbox["y0"] + bbox["y1"]) / 2.0


def compute_skipped_blocks(
    pages: list[dict],
    reading_area: dict,
    layout_filters: dict,
) -> dict[str, str]:
    """Return a map of ``block_id -> skip_reason`` for blocks to skip.

    Reasons: ``outside_reading_area``, ``page_number``,
    ``repeated_header_footer``. The first reason assigned to a block wins.
    """
    skips: dict[str, str] = {}

    # 1. Reading Area crop.
    if reading_area.get("enabled"):
        top = float(reading_area.get("top_percent", 0))
        bottom = float(reading_area.get("bottom_percent", 0))
        left = float(reading_area.get("left_percent", 0))
        right = float(reading_area.get("right_percent", 0))
        threshold = float(reading_area.get("overlap_threshold", 0.5))
        for page in pages:
            width = float(page.get("width", 0))
            height = float(page.get("height", 0))
            if width <= 0 or height <= 0:
                continue
            rect = (
                width * left / 100.0,
                height * top / 100.0,
                width * (1.0 - right / 100.0),
                height * (1.0 - bottom / 100.0),
            )
            for block in page.get("blocks", []):
                bbox = block.get("bbox")
                if not bbox:
                    continue
                if _overlap_ratio(bbox, rect) < threshold:
                    skips.setdefault(block["id"], "outside_reading_area")

    # 2. Page numbers.
    if layout_filters.get("skip_page_numbers"):
        for page in pages:
            height = float(page.get("height", 0))
            if height <= 0:
                continue
            top_band = height * _EDGE_BAND
            bottom_band = height * (1.0 - _EDGE_BAND)
            for block in page.get("blocks", []):
                bbox = block.get("bbox")
                if not bbox:
                    continue
                center_y = _block_center_y(bbox)
                near_edge = center_y <= top_band or center_y >= bottom_band
                if near_edge and looks_like_page_number(block.get("text", "")):
                    skips.setdefault(block["id"], "page_number")

    # 3. Repeated headers / footers (needs at least two pages to repeat).
    if layout_filters.get("skip_repeated_headers_footers") and len(pages) >= 2:
        pages_by_text: dict[str, set] = {}
        block_ids_by_text: dict[str, list[str]] = {}
        for page in pages:
            height = float(page.get("height", 0))
            if height <= 0:
                continue
            top_band = height * _EDGE_BAND
            bottom_band = height * (1.0 - _EDGE_BAND)
            page_number = page.get("page_number")
            for block in page.get("blocks", []):
                bbox = block.get("bbox")
                if not bbox:
                    continue
                center_y = _block_center_y(bbox)
                if not (center_y <= top_band or center_y >= bottom_band):
                    continue
                norm = normalize_edge_text(block.get("text", ""))
                if not norm:
                    continue
                pages_by_text.setdefault(norm, set()).add(page_number)
                block_ids_by_text.setdefault(norm, []).append(block["id"])
        for norm, page_set in pages_by_text.items():
            if len(page_set) >= 2:  # appears on 2+ distinct pages
                for block_id in block_ids_by_text[norm]:
                    skips.setdefault(block_id, "repeated_header_footer")

    return skips
