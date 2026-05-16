# engine/api/

The local FastAPI backend for KalamReader. Local-first, single user, no auth.

## Run the backend

From the repo root:

```
python3.11 -m engine.api.main
```

It serves on `http://127.0.0.1:8765`.

## Endpoints

### `GET /health`

Liveness check. Returns `{"status": "ok", "app": "KalamReader"}`.

### `POST /documents/import`

Upload a PDF as `multipart/form-data` with a field named `file`. The backend
stores the original PDF, parses it with the PyMuPDF parser
(`engine/document_parser/`), saves the structured JSON, and records the
document in the manifest.

```
curl -X POST "http://127.0.0.1:8765/documents/import" \
  -F "file=@tests/fixtures/pdfs/simple_two_page_test.pdf"
```

Response:

```json
{
  "status": "ok",
  "document_id": "doc_20260516_153012_a1b2c3",
  "original_filename": "simple_two_page_test.pdf",
  "stored_pdf_path": "data/documents/original/doc_20260516_153012_a1b2c3.pdf",
  "extracted_json_path": "data/documents/extracted_json/doc_20260516_153012_a1b2c3.json",
  "page_count": 2,
  "block_count": 7,
  "segment_count": 15,
  "parser": "pymupdf",
  "created_at": "2026-05-16T15:30:12+00:00"
}
```

Errors: non-PDF / empty / missing file → `400`; parse failure → `500`.

### `GET /documents`

Lists imported documents (manifest entries, newest first).

```
curl http://127.0.0.1:8765/documents
```

### `GET /documents/{document_id}/segments`

Returns the parsed segments for an imported document.

```
curl http://127.0.0.1:8765/documents/{document_id}/segments
```

Unknown `document_id` → `404`.

## Storage (temporary, pre-database)

| What | Where |
| --- | --- |
| Uploaded PDFs | `data/documents/original/{document_id}.pdf` |
| Extracted JSON | `data/documents/extracted_json/{document_id}.json` |
| Document manifest | `data/documents/document_manifest.json` |

All of this is generated runtime state and is git-ignored. The manifest is a
deliberate stand-in for the SQLite `documents` table and will be replaced when
the database lands (`engine/db/`). Storage logic is isolated in
`engine/storage/document_store.py` to make that swap easy.

## Validation

```
python3.11 tests/test_document_import_api.py
```

Runs the endpoints in-process (FastAPI `TestClient`) against the synthetic
fixture PDF.

## Limitations (Phase 1)

- PDF only — no TXT, no OCR, no scanned-PDF support.
- No SQLite database yet; the manifest is the only index.
- Parsing happens synchronously inside the request (no background job/queue).
- The whole upload is read into memory; fine for normal documents.
- No auth, no rate limiting, no document delete endpoint yet.
