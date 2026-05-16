"""Validation for engine/filters/reading_area.py and apply_filters().

Uses small synthetic parsed-document dicts (US-Letter geometry, 612 x 792 pt)
so block positions are known exactly. Run from the repo root:

    python3.11 tests/test_reading_area_filters.py
"""

from __future__ import annotations

import sys
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))

from engine.filters import apply_filters  # noqa: E402
from engine.filters.reading_area import (  # noqa: E402
    compute_skipped_blocks,
    looks_like_page_number,
)

PAGE_W = 612.0
PAGE_H = 792.0

AREA_OFF = {
    "enabled": False, "top_percent": 0, "bottom_percent": 0,
    "left_percent": 0, "right_percent": 0, "overlap_threshold": 0.5,
}
LAYOUT_OFF = {"skip_page_numbers": False, "skip_repeated_headers_footers": False}


def block(block_id: str, x0, y0, x1, y1, text: str = "body") -> dict:
    return {
        "id": block_id, "page_number": 1, "block_index": 1,
        "block_type": "text", "text": text, "reading_order": 1,
        "bbox": {"x0": x0, "y0": y0, "x1": x1, "y1": y1},
    }


def page(page_number: int, blocks: list[dict]) -> dict:
    return {
        "page_number": page_number, "width": PAGE_W, "height": PAGE_H,
        "blocks": blocks,
    }


def area(**overrides) -> dict:
    merged = dict(AREA_OFF)
    merged.update(overrides)
    return merged


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    # --- Reading Area: top header excluded ---
    pages = [page(1, [
        block("b_head", 72, 40, 540, 58, "Running header"),
        block("b_body", 72, 200, 540, 400, "Main body text."),
    ])]
    skips = compute_skipped_blocks(pages, area(enabled=True, top_percent=12),
                                   LAYOUT_OFF)
    check("reading area excludes a top header block",
          skips.get("b_head") == "outside_reading_area"
          and "b_body" not in skips)

    # --- Reading Area: bottom footer excluded ---
    pages = [page(1, [
        block("b_body", 72, 200, 540, 400, "Main body text."),
        block("b_foot", 72, 740, 540, 758, "Footer line"),
    ])]
    skips = compute_skipped_blocks(pages, area(enabled=True, bottom_percent=12),
                                   LAYOUT_OFF)
    check("reading area excludes a bottom footer block",
          skips.get("b_foot") == "outside_reading_area"
          and "b_body" not in skips)

    # --- Reading Area: side margin excluded ---
    pages = [page(1, [
        block("b_body", 72, 200, 480, 400, "Main body text."),
        block("b_side", 560, 300, 605, 340, "side note"),
    ])]
    skips = compute_skipped_blocks(pages, area(enabled=True, right_percent=15),
                                   LAYOUT_OFF)
    check("reading area excludes a right-margin block",
          skips.get("b_side") == "outside_reading_area"
          and "b_body" not in skips)

    # --- Reading Area disabled: nothing cropped ---
    skips = compute_skipped_blocks(pages, area(enabled=False, right_percent=15),
                                   LAYOUT_OFF)
    check("reading area disabled crops nothing", skips == {})

    # --- Page number detection ---
    pages = [page(1, [
        block("b_body", 72, 200, 540, 400, "Main body text."),
        block("b_num", 300, 745, 320, 760, "12"),
    ])]
    skips = compute_skipped_blocks(
        pages, AREA_OFF,
        {"skip_page_numbers": True, "skip_repeated_headers_footers": False})
    check("page-number block near the bottom edge is skipped",
          skips.get("b_num") == "page_number" and "b_body" not in skips)
    check("looks_like_page_number accepts digits and roman numerals",
          looks_like_page_number("12") and looks_like_page_number("xiv")
          and looks_like_page_number("Page 3")
          and not looks_like_page_number("Introduction"))

    # --- Repeated header/footer detection ---
    pages = [
        page(1, [
            block("p1_head", 72, 40, 540, 58, "Chapter One"),
            block("p1_body", 72, 200, 540, 400, "Unique body of page one."),
        ]),
        page(2, [
            block("p2_head", 72, 40, 540, 58, "Chapter One"),
            block("p2_body", 72, 200, 540, 400, "Unique body of page two."),
        ]),
    ]
    skips = compute_skipped_blocks(
        pages, AREA_OFF,
        {"skip_page_numbers": False, "skip_repeated_headers_footers": True})
    check("repeated header text on multiple pages is skipped",
          skips.get("p1_head") == "repeated_header_footer"
          and skips.get("p2_head") == "repeated_header_footer"
          and "p1_body" not in skips and "p2_body" not in skips)

    # --- apply_filters preserves original_text and reports skips ---
    parsed = {
        "pages": [page(1, [
            block("b_head", 72, 40, 540, 58, "Header"),
            block("b_body", 72, 200, 540, 400, "Body"),
        ])],
        "segments": [
            {"id": "s1", "page_number": 1, "block_id": "b_head",
             "segment_index": 1, "original_text": "Header",
             "display_text": "Header", "clean_tts_text": "Header",
             "language": "unknown"},
            {"id": "s2", "page_number": 1, "block_id": "b_body",
             "segment_index": 1, "original_text": "Body text (here).",
             "display_text": "Body text (here).",
             "clean_tts_text": "Body text (here).", "language": "unknown"},
        ],
    }
    result = apply_filters(parsed, {
        "reading_area": {"enabled": True, "top_percent": 12},
        "text_filters": {"remove_round_brackets": True},
    })
    seg1 = result["all_segments"][0]
    seg2 = result["all_segments"][1]
    check("apply_filters preserves original_text exactly",
          seg1["original_text"] == "Header"
          and seg2["original_text"] == "Body text (here).")
    check("apply_filters skips a block outside the reading area",
          seg1["is_skipped"] and seg1["skip_reason"] == "outside_reading_area")
    check("apply_filters applies text filters to clean_tts_text",
          seg2["clean_tts_text"] == "Body text ." and not seg2["is_skipped"])
    check("visible_segments excludes skipped segments",
          [s["id"] for s in result["visible_segments"]] == ["s2"])
    check("apply_filters stats report the skip reason",
          result["stats"]["skipped_segment_count"] == 1
          and result["stats"]["skip_reasons"].get("outside_reading_area") == 1)

    print()
    failed = [n for n, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
