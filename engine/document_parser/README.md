# engine/document_parser/

Document parsing for Zayn. Every parser extracts a PDF into the
non-negotiable Zayn shape — it never flattens the PDF into one giant string:

```
document
  -> pages
       -> blocks (with bounding boxes + reading order)
            -> segments (sentence-like reading units)
```

## Parser backends

Zayn supports multiple parser backends behind one registry
(`parse_pdf(pdf_path, parser=...)`):

| Parser | When to use |
| --- | --- |
| `pymupdf` | **Fast default.** Clean, selectable-text PDFs. |
| `docling` | **Advanced.** Complex layouts — multi-column, tables, headers/footers, harder academic/textbook PDFs. Optional backend. |
| `mistral_ocr` | **Cloud Advanced.** Paid Mistral OCR for difficult scanned/layout-heavy PDFs. Runs only after user cost confirmation. |
| `auto` | Simple routing: PyMuPDF first, escalates to Docling if the result looks sparse *and* Docling is available. |

PyMuPDF stays the fast default. Docling
([docling-project/docling](https://github.com/docling-project/docling)) is
**MIT-licensed** — preferred over GPL tools like Marker/Surya. A future phase
adds an OCR / VLM fallback for scanned PDFs; the registry interface is built to
accept it the same way.

> **Docling availability:** Docling and Chatterbox-TTS pin **conflicting
> `torch` versions** (Docling wants torch 2.12 / transformers 5.8 / numpy 2.x;
> Chatterbox needs torch 2.6 / transformers 5.2 / numpy 1.x). They cannot share
> one Python environment. In an environment set up for TTS, `parser=docling`
> reports unavailable and Zayn keeps working on PyMuPDF. To use Docling,
> install it in a **separate / isolated** Python environment. `docling` is
> therefore **not** in `requirements.txt`.

The desktop UI can set up the optional worker automatically from
**Clean -> Advanced Parser -> Set up Advanced Parser**. Zayn creates and
verifies:

```
~/.venvs/zayn-docling/bin/python
```

Under the hood it runs this repo-root command:

```
bash scripts/setup_docling_worker_env.sh
```

Manual settings are only needed if automatic setup fails. The standard path is:

```
~/.venvs/zayn-docling/bin/python
```

You can also export it before starting the backend:

```
export ZAYN_DOCLING_PYTHON="$HOME/.venvs/zayn-docling/bin/python"
```

Until that path exists and can import `docling`, the frontend labels Advanced
Docling as not configured and prevents selecting it.

Mistral OCR uses `mistral-ocr-latest` by default and estimates cost as
`pages / 1000` dollars. For long documents it receives only the requested page
range/section PDF, never the whole textbook unless the user confirms full
document parsing. See `docs/MISTRAL_OCR_PARSER.md`.

Files:

- `base.py` — the parser contract: valid parser names, `ParserError`,
  `ParserUnavailableError`.
- `parser_registry.py` — `parse_pdf(pdf_path, parser=...)` dispatch + `auto`
  routing, and `parser_status()`.
- `pymupdf_parser.py` — the PyMuPDF backend. `parse_pdf_to_document_json()`.
- `docling_parser.py` — the optional Docling adapter. `is_docling_available()`,
  `parse_pdf_to_document_json_docling()`.
- `providers/mistral_ocr_provider.py` — the optional Mistral OCR adapter,
  page-range PDF creation, cost estimate, and OCR response conversion.
- `schemas.py` — typed dataclasses for `BBox`, `Block`, `Page`, `Segment`,
  `DocumentMeta`, `ParsedDocument`.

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
python3.11 -m engine.document_parser.audit path/to/file.pdf --parser docling
python3.11 -m engine.document_parser.audit path/to/file.pdf --compare-parsers
```

Flags: `--parser pymupdf|docling|auto` (which backend to audit with),
`--compare-parsers` (audit with PyMuPDF *and* Docling and write a side-by-side
`{stem}__compare.md`/`.json`), `--top/--bottom/--left/--right` (Reading Area
margin % to simulate), `--apply-default-filters`, `--sample-segments N`,
`--output-dir DIR`. If Docling is unavailable, `--parser docling` and
`--compare-parsers` report that clearly rather than crashing.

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
- **Docling is optional.** PyMuPDF fast path works without it; Docling requires
  an isolated worker environment.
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

## Long Documents

Large PDFs are parsed section-by-section. PyMuPDF accepts 1-based page ranges, while Docling uses native page ranges and internally chunks long section requests so textbooks do not require one huge Advanced parse. See `docs/LONG_DOCUMENT_ENGINE.md`.
