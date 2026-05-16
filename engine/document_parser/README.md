# engine/document_parser/

Document parsing for KalamReader. This folder currently holds the **Phase 0
Spike C** parser: digital-PDF text extraction with **PyMuPDF**.

## What this spike does

Given a PDF, it extracts structured text into the non-negotiable KalamReader
shape — it never flattens the PDF into one giant string:

```
document
  -> pages
       -> blocks (with bounding boxes + reading order)
            -> segments (sentence-like reading units)
```

Files:

- `schemas.py` — typed dataclasses for `BBox`, `Block`, `Page`, `Segment`,
  `DocumentMeta`, `ParsedDocument`.
- `pymupdf_parser.py` — the parser and its CLI. Key function:
  `parse_pdf_to_document_json(pdf_path) -> dict`.

## Install dependencies

```
pip3.11 install -r requirements.txt
```

This spike needs `pymupdf`.

## Parse a PDF

Run from the repo root:

```
python3.11 -m engine.document_parser.pymupdf_parser path/to/file.pdf
```

The CLI parses the PDF, writes JSON to `data/documents/extracted_json/`, and
prints a summary (page / block / segment counts and the first few segments).

Output path pattern:

```
data/documents/extracted_json/{pdf_stem}__pymupdf.json
```

## Inspect the JSON

```
python3.11 -m json.tool data/documents/extracted_json/{pdf_stem}__pymupdf.json | less
```

The JSON has three top-level keys: `document`, `pages` (each with `blocks`),
and `segments`. Each block carries a `bbox` and `reading_order`; each segment
carries `original_text`, `display_text`, and `clean_tts_text` separately so
later phases can edit display/TTS text without destroying the original.

## Audit tool — is PyMuPDF enough for this PDF?

`audit.py` is a diagnostic tool. It parses a PDF, analyses extraction quality,
optionally simulates a Reading Area crop, and writes a Markdown + JSON report.
It changes nothing in the pipeline — it just tells you what a document needs.

```
python3.11 -m engine.document_parser.audit path/to/file.pdf
python3.11 -m engine.document_parser.audit path/to/file.pdf --top 10 --bottom 8 --apply-default-filters
```

Flags: `--top/--bottom/--left/--right` (Reading Area margin % to simulate),
`--apply-default-filters` (also simulate the default text/layout filters),
`--sample-segments N` (preview count, default 20), `--output-dir DIR`.

Reports are written to:

```
data/documents/audits/{pdf_stem}__audit.md
data/documents/audits/{pdf_stem}__audit.json
```

### Reading the report

- **Summary / Per-page extraction** — page/block/segment counts, characters per
  page, language mix. Empty or outlier pages are flagged.
- **Warnings** — sparse text, corrupt characters, multi-column hints, edge
  clutter.
- **Suspected repeated headers/footers & page numbers** — what a Reading Area
  crop or the layout filters would clean up.
- **Margin / filter simulation** — before/after segment counts for the margins
  you passed.
- **Recommendation** — one of:
  - **PyMuPDF likely sufficient** — clean extraction, no layout problems.
  - **Try Reading Area margins** — usable, but headers/footers/page numbers or
    edge clutter were found; enable the Reading Area crop + layout filters.
  - **Needs Docling/layout parser** — the page looks multi-column; PyMuPDF's
    reading order is unreliable (Docling is a later phase).
  - **Needs OCR/VLM fallback** — text is sparse or corrupted; the PDF is likely
    scanned (OCR is a later phase).

The recommendation is a conservative heuristic — always confirm by ear/eye.

## Test fixture

`tests/fixtures/pdfs/simple_two_page_test.pdf` is a synthetic two-page PDF
(title, paragraphs, a repeated header, a footer/page number, Arabic words, and
transliterated Islamic terms). Regenerate it with:

```
python3.11 tests/fixtures/make_simple_pdf.py
```

Validate the parser against it with:

```
python3.11 tests/test_pymupdf_parser.py
```

## Limitations (Phase 0 — intentional)

- **No OCR.** Scanned/image-only PDFs will yield little or no text.
- **No Docling and no Marker/Surya.** PyMuPDF fast path only.
- **No layout intelligence.** Every block is typed `text`; there is no
  heading / figure / table classification.
- **No header/footer or page-number filtering.** Repeated page artifacts are
  extracted as ordinary blocks.
- **No margin filtering** and **no table detection.**
- PyMuPDF block order may be wrong on **complex or multi-column** layouts;
  reading order is just PyMuPDF's sorted block order.
- Segmentation is basic punctuation splitting (`.` `?` `!` `؛` `؟`) — no
  abbreviation handling and no segment-length capping yet.
- Arabic is tagged with a minimal heuristic only; there is no real language
  detection and no Arabic shaping/bidi handling.
