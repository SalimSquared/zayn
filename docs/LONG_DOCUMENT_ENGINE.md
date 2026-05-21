# Long Document Engine

Zayn supports large PDFs by sectioning them instead of forcing a whole textbook through one synchronous parser call.

## Import Modes

- `normal`: PDFs at or below 75 pages keep the existing single extracted JSON path.
- `large_document`: PDFs above 75 pages are registered quickly, split into sections, and only the first section is parsed immediately.

Default section size is 25 pages.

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

## Page Range Parsing

PyMuPDF supports 1-based `page_start` / `page_end` extraction. Docling runs section-by-section by creating a temporary page-range PDF and mapping page numbers back to the original document.

## Reader Behavior

For large documents, the reader loads the active section only. The header shows the current page range and provides Previous / Next / Prepare next controls. Pending sections are parsed on demand.

## Fallback Rules

If Advanced/Docling fails for a section, Zayn falls back to Fast/PyMuPDF for that section and records the error on the section. One failed section should not destroy the whole document.

## Filters and TTS

Reading Setup filters apply to parsed sections and are saved on the document. New section parses re-apply the saved settings. Segment TTS lookup searches sectioned JSON files, preserving the existing `/tts/segments/{document_id}/{segment_id}` endpoint.

## Future Work

- true background parse queue
- chapter/table-of-contents detection
- virtualized full-book scroll
- OCR per section
- automatic next-section preparse
- embeddings/retrieval per section
