# Zayn Document Context Engine

Zayn should not answer broad document questions from a tiny top-N retrieval set.
For long or sectioned documents, the assistant now builds context from document
coverage, section summaries, and representative segments.

## Coverage

Zayn records how much of a document is ready:

- total pages
- normal vs large-document mode
- ready, pending, and failed sections
- parsed page count and percent
- total readable segments available
- current section and first content-bearing section

If only part of a book is indexed, Zayn should say which pages are available
instead of implying the PDF was not uploaded.

## Context Strategies

Zayn chooses one of three document context strategies:

- `specific`: selected passage, nearby context, and relevant retrieval results.
- `section`: current section/page range with representative section text.
- `whole_document`: document map, section summaries, and supporting segments
  across parsed sections.

Broad questions like “What is this document about?” use `whole_document`.
Targeted questions still use retrieval.

## Document Maps

Document maps live locally under:

```text
~/Library/Application Support/com.zayn/data/document_maps/{document_id}.json
```

The first version is heuristic and local-only. It extracts headings, short
summaries, and key segments from parsed sections. It does not require an LLM.

## Low-Information Fallback

If retrieval returns mostly title pages, copyright, ISBN, publisher text, table
of contents, or very short fragments, Zayn expands to the document map before
answering. This prevents front matter from masquerading as the whole document.

## Prepare Full Document

For sectioned documents around 100 pages or less, Zayn can prepare all pending
sections with Fast Local PyMuPDF:

```http
POST /documents/{document_id}/prepare-full
```

Cloud OCR and advanced parsers remain explicit choices and should not run as a
silent paid/full-document operation.

