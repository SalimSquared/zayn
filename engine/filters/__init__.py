"""Reading cleanup filters for KalamReader.

Given a parsed document and a filter-settings object, this package decides
which segments to skip and computes the clean TTS text for each segment — all
without ever destroying ``original_text``.

Every segment ends up with:
  - original_text   : exact extracted text (never modified)
  - display_text    : what the reader shows
  - clean_tts_text  : what Zayn speaks (after text filters)
  - is_skipped      : whether the segment is hidden / not read
  - skip_reason     : why it was skipped, or None
"""

from __future__ import annotations

import copy

from engine.filters import reading_area, text_filters

DEFAULT_FILTER_SETTINGS: dict = {
    "reading_area": {
        "enabled": False,
        "top_percent": 0,
        "bottom_percent": 0,
        "left_percent": 0,
        "right_percent": 0,
        "overlap_threshold": 0.5,
    },
    "text_filters": {
        "remove_round_brackets": False,
        "remove_square_brackets": False,
        "remove_curly_brackets": False,
        "remove_urls": True,
        "remove_citations": False,
        "remove_repeated_whitespace": True,
        "skip_empty_segments": True,
    },
    "layout_filters": {
        "skip_page_numbers": True,
        "skip_repeated_headers_footers": True,
    },
}


def _coerce_bool(value: object, default: bool) -> bool:
    return value if isinstance(value, bool) else default


def _coerce_number(
    value: object, default: float, low: float, high: float,
) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return default
    return float(min(high, max(low, value)))


def normalize_settings(raw: object) -> dict:
    """Merge user-supplied settings over the defaults, coercing every value.

    Unknown keys are dropped; missing keys fall back to defaults. The result is
    always a complete, well-typed settings object.
    """
    raw_dict = raw if isinstance(raw, dict) else {}
    result = copy.deepcopy(DEFAULT_FILTER_SETTINGS)

    area = raw_dict.get("reading_area")
    if isinstance(area, dict):
        result["reading_area"]["enabled"] = _coerce_bool(
            area.get("enabled"), False)
        for key in (
            "top_percent", "bottom_percent", "left_percent", "right_percent",
        ):
            result["reading_area"][key] = _coerce_number(
                area.get(key), 0, 0, 49)
        result["reading_area"]["overlap_threshold"] = _coerce_number(
            area.get("overlap_threshold"), 0.5, 0.0, 1.0)

    text = raw_dict.get("text_filters")
    if isinstance(text, dict):
        for key, default in DEFAULT_FILTER_SETTINGS["text_filters"].items():
            result["text_filters"][key] = _coerce_bool(text.get(key), default)

    layout = raw_dict.get("layout_filters")
    if isinstance(layout, dict):
        for key, default in DEFAULT_FILTER_SETTINGS["layout_filters"].items():
            result["layout_filters"][key] = _coerce_bool(
                layout.get(key), default)

    return result


def apply_filters(parsed: dict, settings: object) -> dict:
    """Apply filter settings to a parsed document.

    Returns a dict with:
      - settings         : the normalized settings used
      - all_segments     : every segment, each with is_skipped / skip_reason /
                           clean_tts_text set (original_text untouched)
      - visible_segments : the non-skipped segments only
      - stats            : counts and a skip-reason histogram
    """
    settings = normalize_settings(settings)
    pages = parsed.get("pages", [])
    base_segments = parsed.get("segments", [])

    block_skips = reading_area.compute_skipped_blocks(
        pages, settings["reading_area"], settings["layout_filters"])

    text_settings = settings["text_filters"]
    skip_empty = text_settings.get("skip_empty_segments", True)

    all_segments: list[dict] = []
    skip_reasons: dict[str, int] = {}
    for segment in base_segments:
        original_text = segment.get("original_text", "")
        clean = text_filters.clean_text(original_text, text_settings)

        is_skipped = False
        skip_reason: str | None = None
        block_id = segment.get("block_id")
        if block_id in block_skips:
            is_skipped = True
            skip_reason = block_skips[block_id]
        elif skip_empty and not clean.strip():
            is_skipped = True
            skip_reason = "empty_after_filtering"

        updated = dict(segment)
        updated["original_text"] = original_text  # preserved verbatim
        updated["display_text"] = segment.get("display_text", original_text)
        updated["clean_tts_text"] = clean
        updated["is_skipped"] = is_skipped
        updated["skip_reason"] = skip_reason
        all_segments.append(updated)
        if skip_reason is not None:
            skip_reasons[skip_reason] = skip_reasons.get(skip_reason, 0) + 1

    visible = [s for s in all_segments if not s["is_skipped"]]
    return {
        "settings": settings,
        "all_segments": all_segments,
        "visible_segments": visible,
        "stats": {
            "segment_count_before": len(base_segments),
            "segment_count_after": len(visible),
            "skipped_segment_count": len(all_segments) - len(visible),
            "skip_reasons": skip_reasons,
        },
    }
