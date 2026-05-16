# engine/filters/

Reading cleanup for KalamReader — a NaturalReader-style **Reading Area** crop
plus basic **text filters**. The job of this package is to decide which
segments to skip and what Zayn should actually speak, **without ever destroying
the original extracted text**.

## Non-negotiable rule

Every segment keeps all of these:

- `original_text` — exact extracted text, never modified
- `display_text` — what the reader shows
- `clean_tts_text` — what Zayn speaks (after text filters)
- `is_skipped` — whether the segment is hidden / not read
- `skip_reason` — why it was skipped, or `null`

Filters are always re-derived from `original_text` + page geometry, so applying
or changing filters is fully reversible.

## Files

- `text_filters.py` — `clean_text(text, settings)`: URL / bracket / citation
  removal and whitespace normalization.
- `reading_area.py` — `compute_skipped_blocks(pages, ...)`: Reading Area crop,
  page-number detection, repeated header/footer detection.
- `__init__.py` — `DEFAULT_FILTER_SETTINGS`, `normalize_settings()`, and
  `apply_filters(parsed, settings)` which combines everything.

## Reading Area (v1)

Margins are percentages of page width/height. For each page a readable
rectangle is computed; a block whose bounding-box overlap with that rectangle
is below `overlap_threshold` (default 0.5) is skipped as `outside_reading_area`.
Coordinates follow PyMuPDF: origin top-left, y increases downward, points.

## Layout filters

- **Page numbers** — short, mostly-numeric/roman blocks near a page edge
  (top/bottom 12%) are skipped as `page_number`.
- **Repeated headers/footers** — edge blocks whose normalized text (lowercased,
  digits removed) repeats across 2+ pages are skipped as
  `repeated_header_footer`.

## Text filters

`remove_urls`, `remove_round_brackets`, `remove_square_brackets`,
`remove_curly_brackets`, `remove_citations` (simple `[12]` / `(Smith, 2020)`
forms), `remove_repeated_whitespace`, and `skip_empty_segments` (a segment
whose `clean_tts_text` becomes empty is skipped as `empty_after_filtering`).

## Known limitations

- Rotated pages are not handled — bounding boxes are assumed axis-aligned
  (`TODO` in `reading_area.py`).
- Repeated header/footer matching is exact on normalized text; near-duplicates
  (different wording per chapter) are not caught.
- Bracket removal is non-nested and conservative.
- No layout classification (headings/figures/tables) and no OCR — that is later
  phase work.
