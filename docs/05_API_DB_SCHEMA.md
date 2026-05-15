# 05 — KalamReader API and Database Schema

## Database choice

Use SQLite for local-first persistence.

Recommended Python ORM:

- SQLModel, or
- SQLAlchemy 2.0.

Use whichever is easier for the agent team, but keep models clean and typed.

## Core tables

### documents

```sql
CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  original_file_path TEXT NOT NULL,
  file_type TEXT NOT NULL,
  page_count INTEGER,
  language_hint TEXT,
  parser_used TEXT,
  extraction_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_opened_at TEXT,
  last_segment_id TEXT,
  last_position_ms INTEGER DEFAULT 0
);
```

### pages

```sql
CREATE TABLE pages (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  page_number INTEGER NOT NULL,
  width REAL,
  height REAL,
  rendered_image_path TEXT,
  raw_text TEXT,
  parse_confidence REAL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(document_id) REFERENCES documents(id)
);
```

### blocks

```sql
CREATE TABLE blocks (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  page_id TEXT NOT NULL,
  block_type TEXT NOT NULL,
  text TEXT NOT NULL,
  bbox_x0 REAL,
  bbox_y0 REAL,
  bbox_x1 REAL,
  bbox_y1 REAL,
  reading_order INTEGER NOT NULL,
  confidence REAL,
  is_skipped INTEGER NOT NULL DEFAULT 0,
  skip_reason TEXT,
  metadata_json TEXT,
  FOREIGN KEY(document_id) REFERENCES documents(id),
  FOREIGN KEY(page_id) REFERENCES pages(id)
);
```

### segments

```sql
CREATE TABLE segments (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  page_id TEXT,
  block_id TEXT,
  paragraph_index INTEGER NOT NULL,
  sentence_index INTEGER NOT NULL,
  original_text TEXT NOT NULL,
  clean_text TEXT NOT NULL,
  display_text TEXT NOT NULL,
  language TEXT,
  char_start INTEGER,
  char_end INTEGER,
  audio_status TEXT NOT NULL DEFAULT 'missing',
  audio_path TEXT,
  audio_duration_ms INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(document_id) REFERENCES documents(id),
  FOREIGN KEY(page_id) REFERENCES pages(id),
  FOREIGN KEY(block_id) REFERENCES blocks(id)
);
```

### tts_cache

```sql
CREATE TABLE tts_cache (
  id TEXT PRIMARY KEY,
  segment_id TEXT NOT NULL,
  text_hash TEXT NOT NULL,
  voice_profile_id TEXT NOT NULL,
  tts_engine TEXT NOT NULL,
  model_version TEXT,
  speed REAL NOT NULL DEFAULT 1.0,
  exaggeration REAL,
  cfg_weight REAL,
  audio_path TEXT NOT NULL,
  duration_ms INTEGER,
  created_at TEXT NOT NULL,
  FOREIGN KEY(segment_id) REFERENCES segments(id)
);
```

### voice_profiles

```sql
CREATE TABLE voice_profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  engine TEXT NOT NULL,
  language TEXT,
  reference_audio_path TEXT,
  speed REAL NOT NULL DEFAULT 1.0,
  exaggeration REAL,
  cfg_weight REAL,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

### document_settings

```sql
CREATE TABLE document_settings (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL,
  settings_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(document_id) REFERENCES documents(id)
);
```

### pronunciation_rules

```sql
CREATE TABLE pronunciation_rules (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  document_id TEXT,
  pattern TEXT NOT NULL,
  replacement TEXT NOT NULL,
  case_sensitive INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(document_id) REFERENCES documents(id)
);
```

### jobs

```sql
CREATE TABLE jobs (
  id TEXT PRIMARY KEY,
  job_type TEXT NOT NULL,
  status TEXT NOT NULL,
  document_id TEXT,
  segment_id TEXT,
  progress REAL DEFAULT 0,
  message TEXT,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

## API design

Base URL during development:

```txt
http://127.0.0.1:8765
```

## Health

### GET /health

Returns:

```json
{
  "status": "ok",
  "engine": "kalamreader",
  "version": "0.1.0"
}
```

## Documents

### GET /documents

Returns document summaries.

```json
[
  {
    "id": "doc_123",
    "title": "Membrane Transport Notes",
    "fileType": "pdf",
    "pageCount": 24,
    "extractionStatus": "ready",
    "lastOpenedAt": "2026-05-15T20:00:00Z",
    "progressPercent": 0.43
  }
]
```

### POST /documents/import

Accepts multipart file upload.

Request:

```txt
file: PDF/TXT
```

Response:

```json
{
  "documentId": "doc_123",
  "status": "pending",
  "jobId": "job_abc"
}
```

The backend should begin extraction in a background job.

### GET /documents/{document_id}

Returns full document metadata.

### DELETE /documents/{document_id}

Later. Should remove DB rows and optionally files/cache.

## Jobs

### GET /jobs/{job_id}

Returns job status.

```json
{
  "id": "job_abc",
  "jobType": "parse_document",
  "status": "running",
  "progress": 0.35,
  "message": "Parsing page 8 of 24"
}
```

## Segments

### GET /documents/{document_id}/segments

Returns reading segments.

```json
{
  "documentId": "doc_123",
  "segments": [
    {
      "id": "seg_001",
      "pageNumber": 1,
      "paragraphIndex": 0,
      "sentenceIndex": 0,
      "displayText": "Every cell in your body is like a water-filled factory.",
      "audioStatus": "missing",
      "durationMs": null
    }
  ]
}
```

### PATCH /segments/{segment_id}

Later: allow editing segment text.

## TTS

### POST /tts/segment/{segment_id}

Ensures audio exists for a segment.

Request:

```json
{
  "voiceProfileId": "voice_default",
  "forceRegenerate": false
}
```

Response if cached:

```json
{
  "segmentId": "seg_001",
  "audioStatus": "ready",
  "audioId": "aud_001",
  "audioUrl": "http://127.0.0.1:8765/audio/aud_001",
  "durationMs": 4200,
  "cacheHit": true
}
```

Response if generated:

```json
{
  "segmentId": "seg_001",
  "audioStatus": "ready",
  "audioId": "aud_001",
  "audioUrl": "http://127.0.0.1:8765/audio/aud_001",
  "durationMs": 4200,
  "cacheHit": false
}
```

### POST /tts/prebuffer

Request:

```json
{
  "segmentIds": ["seg_002", "seg_003", "seg_004"],
  "voiceProfileId": "voice_default"
}
```

Response:

```json
{
  "queued": ["seg_002", "seg_003", "seg_004"]
}
```

### GET /audio/{audio_id}

Serves the local audio file.

## Settings

### GET /settings

Returns global app settings.

### PATCH /settings

Updates global settings.

### GET /documents/{document_id}/settings

Returns per-document settings.

### PATCH /documents/{document_id}/settings

Updates per-document settings and may require regenerating reading stream/audio.

Important: changing filters should not immediately delete old audio. Mark affected segments stale.

## Progress

### POST /progress

Request:

```json
{
  "documentId": "doc_123",
  "segmentId": "seg_045",
  "positionMs": 1200
}
```

Response:

```json
{
  "ok": true
}
```

## Voice profiles

### GET /voices

Returns available voice profiles.

### POST /voices

Creates a voice profile.

### PATCH /voices/{voice_id}

Updates voice profile.

## Pronunciation rules

### GET /pronunciation-rules

Query:

```txt
scope=global
document_id=doc_123
```

### POST /pronunciation-rules

Create rule.

### PATCH /pronunciation-rules/{rule_id}

Update rule.

## API implementation notes

- Use Pydantic models for request/response schemas.
- Do not expose raw filesystem paths to frontend unless necessary.
- Audio files should be served through API route.
- Validate file extensions and MIME types.
- Avoid blocking endpoints for long parse/TTS jobs.
- Use background tasks for parsing and prebuffering.
- Return useful errors.

## Status enums

Document extraction status:

```txt
pending
running
ready
failed
needs_ocr
```

Audio status:

```txt
missing
queued
generating
ready
error
stale
```

Job status:

```txt
pending
running
complete
failed
cancelled
```

## Migration rule

Use migrations early if possible.

If using SQLModel/SQLAlchemy, define models first, then either:

- create tables automatically for early MVP,
- migrate to Alembic once schema stabilizes.

## Testing fixtures

Create:

```txt
tests/fixtures/
  pdfs/
    clean_text.pdf
    scanned_sample.pdf
    textbook_columns.pdf
    arabic_sample.pdf
  txt/
    simple.txt
```

Do not rely only on synthetic examples.
