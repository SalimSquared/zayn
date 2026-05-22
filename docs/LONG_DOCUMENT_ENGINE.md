# Long Document Engine

Zayn supports large PDFs by sectioning them instead of forcing a whole textbook through one synchronous parser call.

## Import Modes

- `normal`: PDFs at or below 75 pages keep the existing single extracted JSON path.
- `large_document`: PDFs above 75 pages are registered quickly, split into sections, and only the first section is parsed immediately.

Default section size is 25 pages.

Large documents default to Advanced/Docling when import uses the default `auto` parser. This is intentional: longer books usually benefit more from layout-aware parsing, even when it takes longer.

## Storage Layout

Large documents use:

```text
~/Library/Application Support/com.zayn/data/documents/extracted_json/{document_id}/
  manifest.json
  sections/
    section_0001__pages_1_25.json
    section_0002__pages_26_50.json
```

The section manifest records page ranges, parser, status, counts, errors, and the active section.

## Advanced Page Range Parsing

PyMuPDF supports 1-based `page_start` / `page_end` extraction. Docling now uses Docling's native page-range support directly, so original page numbers are preserved without manufacturing temporary PDFs.

For reliability, a visible large-document section can be parsed by Docling in smaller internal chunks. The default internal Docling chunk is 5 pages, controlled by:

```text
ZAYN_DOCLING_CHUNK_PAGES=5
```

The default Docling worker timeout is intentionally long because Advanced parsing can be slow on OCR-heavy books:

```text
ZAYN_DOCLING_TIMEOUT_SECONDS=900
```

## Reader Behavior

For large documents, the reader loads the active section only. The header shows the current page range and provides Previous / Next / Prepare next controls. Pending sections are parsed on demand.

For shorter sectioned documents, such as cloud-OCR imports or PDFs around 100
pages or less, the reader can also prepare every pending section with:

```http
POST /documents/{document_id}/prepare-full
```

The v1 full-prep path uses Fast Local/PyMuPDF by default. Advanced local and
cloud parsing remain explicit choices.

## Assistant Awareness

Zayn's assistant now receives document coverage metadata before answering:
parsed pages, total pages, ready/pending/failed sections, first content-bearing
section, and section summaries when available. Broad questions use a document
map instead of only the active section, so front matter and title pages no
longer masquerade as the whole document.

## Failure Rules

If Advanced/Docling fails for a section, Zayn records that section as `failed` with a clear error message. Zayn does not silently fall back to Fast/PyMuPDF for large-document defaults, because parser failures need to be visible and fixable. The user can still explicitly choose Fast for a section if they want the escape hatch.

Docling table items are preserved as readable Markdown-style table blocks when Docling exposes them.

## Filters and TTS

Reading Setup filters apply to parsed sections and are saved on the document. New section parses re-apply the saved settings. Segment TTS lookup searches sectioned JSON files, preserving the existing `/tts/segments/{document_id}/{segment_id}` endpoint.

## Future Work

- true background parse queue
- chapter/table-of-contents detection
- virtualized full-book scroll
- OCR per section
- automatic next-section preparse
- embeddings/retrieval per section
