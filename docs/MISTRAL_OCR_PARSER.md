# Mistral OCR Cloud Parser

Mistral OCR is Zayn's first Cloud Advanced parser. It is meant for PDFs where
local extraction struggles: scanned pages, dense textbooks, tables, equations,
mixed Arabic/English text, and complex layouts.

## Safety Model

Mistral OCR is optional and paid. Zayn never runs it silently.

- The API key is stored in local settings or read from `MISTRAL_API_KEY` /
  `ZAYN_MISTRAL_API_KEY`.
- Reading Setup shows the estimated page cost before parsing.
- Section parsing requires `confirm_cloud_cost=true`.
- For large documents, Zayn uploads only the requested section PDF pages.
- Full-document parsing is implemented as section-by-section OCR, not one giant
  textbook upload.

The estimate used in the UI and API is:

```text
estimated_cost_usd = pages / 1000
```

## Settings

Settings -> Parser / Cloud OCR contains:

- Mistral OCR enabled toggle
- Mistral API key
- OCR model, default `mistral-ocr-latest`
- Test connection button

The connection test checks credentials without processing OCR pages.

## Storage And Metadata

Mistral OCR output is converted into Zayn's normal parser schema:

- `document`
- `pages`
- `blocks`
- `segments`

The parser metadata records:

- `parser=mistral_ocr`
- `provider=mistral_ocr`
- `model=mistral-ocr-latest`
- page range
- pages processed
- estimated cost

For sectioned long documents, output is saved under the existing section JSON
layout:

```text
data/documents/extracted_json/{document_id}/sections/
```

Generated OCR JSON and uploaded PDFs are runtime data and should not be
committed.

## Parser Comparison

- Fast Local / PyMuPDF: fastest and fully local, best for clean selectable text.
- Advanced Local / Docling: local layout-aware parsing, slower but private.
- Cloud Advanced / Mistral OCR: paid cloud OCR, strongest option for difficult
  layouts and scanned or multilingual documents.

## Current Limitations

- Automated tests mock the Mistral client and do not call the real API.
- Mistral OCR pages are converted from Markdown blocks; exact PDF coordinates are
  not currently preserved.
- Full-document cloud parsing runs sequentially through sections.
- There is not yet a background job queue or resumable cloud parse planner.
