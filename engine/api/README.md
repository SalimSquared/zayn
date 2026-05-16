# engine/api/

The local FastAPI backend for Zayn. Local-first, single user, no auth.

## Run the backend

From the repo root:

```
python3.11 -m engine.api.main
```

It serves on `http://127.0.0.1:8765`.

## Endpoints

### `GET /health`

Liveness check. Returns `{"status": "ok", "app": "Zayn"}`.

### `POST /documents/import`

Upload a PDF as `multipart/form-data` with a field named `file`, and an
optional `parser` field (`pymupdf` — default, `docling`, or `auto`). The
backend stores the original PDF, parses it with the chosen backend
(`engine/document_parser/`), saves the structured JSON, and records the
document in the manifest.

```
curl -X POST "http://127.0.0.1:8765/documents/import" \
  -F "file=@tests/fixtures/pdfs/simple_two_page_test.pdf" \
  -F "parser=pymupdf"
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

Returns the parsed segments for an imported document. By default only the
non-skipped reading stream is returned; pass `?include_skipped=true` to also
get filtered-out segments (for debugging).

```
curl http://127.0.0.1:8765/documents/{document_id}/segments
curl "http://127.0.0.1:8765/documents/{document_id}/segments?include_skipped=true"
```

Unknown `document_id` → `404`.

### `GET /documents/{document_id}/filters`

Returns the document's saved filter settings, or the defaults if none are
saved. Settings cover the Reading Area crop, layout filters (page numbers,
repeated headers/footers), and text filters (URLs, brackets, citations).

### `POST /documents/{document_id}/filters`

Applies filter settings to a document. Recomputes every segment's
`clean_tts_text` and skip state from the untouched `original_text` + page
geometry, rewrites the extracted JSON, and persists the settings on the
manifest entry. Returns counts, a skip-reason histogram, and the filtered
(non-skipped) reading stream. `original_text` is never modified, so filters
are fully re-applyable.

### `POST /tts/segments/{document_id}/{segment_id}`

Generates Zayn TTS audio for a single segment (one segment at a time — never a
whole document) and returns a playable audio URL. Identical text + settings are
served from cache.

```
curl -X POST http://127.0.0.1:8765/tts/segments/{document_id}/{segment_id}
```

Response:

```json
{
  "status": "ok",
  "document_id": "...",
  "segment_id": "p1_b1_s1",
  "voice_profile": "zayn",
  "language": "en",
  "cached": false,
  "audio_path": "data/audio_cache/segments/..._zayn__en__<hash>.wav",
  "audio_url": "http://127.0.0.1:8765/audio/segments/..._zayn__en__<hash>.wav",
  "duration_ms": 4200
}
```

A second call with the same segment/text/settings returns `"cached": true`.
Language is routed by majority script: Arabic-script segments use
`ChatterboxMultilingualTTS` with `language_id="ar"`; everything else uses
`ChatterboxTTS`. Errors: unknown document/segment → `404`; missing Zayn
reference clip → `400` (with the exact path to add it); generation failure →
`500`.

### `GET /audio/segments/{audio_filename}`

Serves a cached segment WAV. Only files inside `data/audio_cache/segments/` are
served; path traversal is rejected. Unknown file → `404`.

```
curl -L http://127.0.0.1:8765/audio/segments/{audio_filename} -o segment.wav
```

### `GET /assistant/status`

Returns whether the study assistant is configured, along with its provider/model details if so.

### `GET /documents/{document_id}/search`

Search for text within a document's segments. Returns top matching segments with their text and page numbers. Uses SQLite FTS5.

```json
{
  "document_id": "...",
  "query": "hijrah",
  "results": [
    {
      "segment_id": "p1_b2_s1",
      "page_number": 1,
      "block_id": "p1_b2",
      "segment_index": 1,
      "text": "The Concept of Hijrah",
      "score": -0.8
    }
  ]
}
```

### `POST /documents/{document_id}/ask`

Asks the document-aware study assistant a question based on extracted context.

Request payload:
```json
{
  "question": "Explain this section simply.",
  "active_segment_id": "p1_b2_s1",
  "mode": "ask"
}
```

Available modes: `ask`, `explain`, `summarize`, `study_questions`.

### `GET /settings`
Returns current settings. Masks API keys.

### `POST /settings`
Updates local settings.

### `POST /documents/{document_id}/artifacts/generate`

Generates structured study artifacts based on document context. Saves them to the database.

### `POST /documents/{document_id}/artifacts/{artifact_id}/export-markdown`

Exports a generated artifact to Markdown format. Includes Obsidian-ready YAML frontmatter. It can optionally write to an Obsidian vault folder if configured in settings.

### `POST /documents/{document_id}/notes/export-markdown`
### `POST /documents/{document_id}/highlights/export-markdown`

Exports notes and highlights to Markdown.

## Storage

Zayn now uses a SQLite database (`data/zayn.sqlite3`) as the workspace index and persistence layer.

| What | Where |
| --- | --- |
| Uploaded PDFs | `data/documents/original/{document_id}.pdf` |
| Extracted JSON | `data/documents/extracted_json/{document_id}.json` |
| Document Metadata | `documents` table in SQLite |
| Document Settings | `document_settings` table in SQLite |
| Reading Progress | `reading_progress` table in SQLite |
| Assistant History | `assistant_messages` table in SQLite |
| Notes & Highlights | `notes` & `highlights` tables in SQLite |
| Study Artifacts | `study_artifacts` table in SQLite |
| Segment audio cache | `data/audio_cache/segments/{document_id}__{segment_id}__zayn__{lang}__{hash}.wav` |

The `document_manifest.json` is a legacy compatibility file; on first use, documents are automatically migrated to SQLite. SQLite now tracks metadata, progress, notes, highlights, and assistant messages. Future work will add search, embeddings, a global library, and note export.

## Validation

```
python3.11 tests/test_document_import_api.py
python3.11 tests/test_tts_segment_api.py
```

Both run in-process with FastAPI `TestClient`. The TTS test stays light — it
checks routing, errors, the path-traversal guard, and cache-key behavior, but
does not trigger real Chatterbox generation (model loading is heavy).

To verify real audio generation manually:

```
# 1. start the backend
python3.11 -m engine.api.main

# 2. import the fixture PDF (if you have no documents yet)
curl -X POST "http://127.0.0.1:8765/documents/import" \
  -F "file=@tests/fixtures/pdfs/simple_two_page_test.pdf"

# 3. pick a segment id from the document
curl http://127.0.0.1:8765/documents/{document_id}/segments

# 4. generate audio for one segment (first call generates, ~30s on CPU)
curl -X POST http://127.0.0.1:8765/tts/segments/{document_id}/{segment_id}

# 5. call it again — the response now has "cached": true
# 6. download the WAV from the returned audio_url
curl -L http://127.0.0.1:8765/audio/segments/{audio_filename} -o segment.wav
```

## Limitations (Phase 1)

- PDF only — no TXT, no OCR, no scanned-PDF support.
- No SQLite database yet; the manifest is the only index.
- Parsing and TTS run synchronously inside the request (no background queue).
- TTS generates one segment at a time; no full-document audiobook generation.
- Mixed-language segments are routed by majority script (no per-span splitting).
- The whole upload is read into memory; fine for normal documents.
- No auth, no rate limiting, no document delete endpoint yet.
