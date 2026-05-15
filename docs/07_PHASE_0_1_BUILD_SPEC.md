# 07 — KalamReader Phase 0 and Phase 1 Build Spec

## Goal

Build the first working KalamReader prototype.

This is not the final polished app. This is the first living version:

```txt
Import document
  → extract text
  → segment sentences
  → generate Chatterbox audio
  → play audio
  → highlight sentence
  → save progress
```

## Phase 0: technical spike

Phase 0 proves that the risky pieces work on the target machine.

### Spike A: Chatterbox local TTS

Goal:

```txt
Generate audio from one English paragraph locally.
```

Tasks:

1. Create Python 3.11 environment.
2. Install Chatterbox.
3. Create `engine/tts/chatterbox_spike.py`.
4. Generate `sample_output.wav`.
5. Record runtime and any errors.

Expected output:

```txt
/tmp/kalamreader_spike/sample_output.wav
```

Success criteria:

```txt
Audio is intelligible.
Generation completes locally.
No catastrophic dependency issue.
```

### Spike B: Arabic/Multilingual Chatterbox

Goal:

```txt
Generate or test Arabic/mixed text speech.
```

Tasks:

1. Try Chatterbox multilingual model.
2. Generate from a short Arabic sample.
3. Compare quality informally.
4. Write notes in `docs/SPIKE_RESULTS.md`.

Success criteria:

```txt
We know whether Chatterbox Arabic is acceptable, poor, or needs fallback.
```

### Spike C: PDF extraction

Goal:

```txt
Extract text/blocks from sample PDFs.
```

Tasks:

1. Install PyMuPDF.
2. Parse a clean PDF.
3. Install/test Docling.
4. Parse a complex/scanned/Arabic PDF if available.
5. Save canonical JSON.

Expected files:

```txt
tmp/parsed_clean_pdf.json
tmp/parsed_docling_pdf.json
```

Success criteria:

```txt
At least one parser produces usable structured text for a normal PDF.
```

### Spike D: React playback prototype

Goal:

```txt
Render sentence list and play existing audio chunks with highlighting.
```

Tasks:

1. Create simple React page.
2. Load hardcoded segments.
3. Play local sample audio.
4. Highlight active sentence.
5. Auto-advance to next sentence.

Success criteria:

```txt
Highlight sync loop works.
```

## Phase 1: MVP local reader

Phase 1 turns spikes into a coherent app.

## Phase 1 repo structure

```txt
kalam-reader/
  apps/
    desktop/
      package.json
      src/
  engine/
    pyproject.toml
    api/
    db/
    document_parser/
    filters/
    segmentation/
    storage/
    tts/
  docs/
  tests/
```

## Step 1: initialize backend

Create:

```txt
engine/api/main.py
engine/api/routes/documents.py
engine/api/routes/tts.py
engine/db/models.py
engine/db/session.py
engine/storage/paths.py
```

Health endpoint:

```txt
GET /health
```

Success:

```txt
curl http://127.0.0.1:8765/health
```

returns:

```json
{"status":"ok"}
```

## Step 2: initialize database

Implement tables:

- documents,
- pages,
- blocks,
- segments,
- tts_cache,
- voice_profiles,
- jobs.

For early MVP, auto-create tables on startup is acceptable.

Success:

```txt
database.sqlite appears in app data directory.
```

## Step 3: implement TXT import first

TXT import is easier than PDF and proves the pipeline.

Endpoint:

```txt
POST /documents/import
```

For TXT:

1. save original file,
2. create document row,
3. split text into paragraphs/sentences,
4. create segment rows,
5. mark document ready.

Success:

```txt
Import simple.txt
GET /documents/{id}/segments returns segments
```

## Step 4: implement PDF import with PyMuPDF

For PDF:

1. save original file,
2. extract text blocks per page,
3. create page rows,
4. create block rows,
5. create segment rows,
6. mark ready.

MVP can ignore advanced layout at first.

Success:

```txt
Import clean PDF
Segments appear in reader order
```

## Step 5: implement sentence segmentation

Create:

```txt
engine/segmentation/sentence_splitter.py
```

Function:

```python
def split_into_segments(text: str, language: str | None = None) -> list[str]:
    ...
```

MVP rules:

- split on `.`, `?`, `!`,
- preserve abbreviations as best as reasonable,
- merge very short segments,
- cap overly long segments.

Success:

```txt
No absurd one-word chunks.
No giant chapter-long segment.
```

## Step 6: implement Chatterbox service

Create:

```txt
engine/tts/chatterbox_service.py
engine/tts/cache.py
```

Functions:

```python
def ensure_audio_for_segment(segment_id: str, voice_profile_id: str) -> AudioResult:
    ...
```

Behavior:

1. load segment,
2. apply pronunciation rules later,
3. compute cache key,
4. if cached return path,
5. if missing generate audio,
6. store cache row,
7. update segment audio status,
8. return audio URL metadata.

Success:

```txt
POST /tts/segment/{segment_id}
returns playable audio URL.
```

## Step 7: implement React frontend

Create app with:

- document library,
- import button,
- reader view,
- playback bar.

MVP UI components:

```txt
LibrarySidebar
ReaderView
Sentence
PlaybackBar
```

Success:

```txt
User can select imported doc and see sentences.
```

## Step 8: implement playback sync

Frontend behavior:

1. user presses play,
2. frontend requests audio for current segment,
3. audio starts,
4. active segment highlights,
5. on ended, move to next segment.

Success:

```txt
Audio plays sentence by sentence and highlighting advances.
```

## Step 9: save progress

On segment change or pause:

```txt
POST /progress
```

Store:

- document id,
- current segment id,
- current position ms.

Success:

```txt
Close/reopen returns to last segment.
```

## Step 10: basic filters

Add at least:

- skip round brackets,
- skip square brackets,
- skip URLs.

These operate on `clean_text`.

Do not permanently change `display_text`.

Success:

```txt
Displayed text still shows original.
Spoken text removes enabled filters.
```

## Phase 1 done checklist

The MVP is done when:

```txt
[ ] Backend starts locally.
[ ] Frontend starts locally.
[ ] SQLite database is created.
[ ] TXT import works.
[ ] Clean PDF import works.
[ ] Segments are saved.
[ ] Chatterbox generates audio for one segment.
[ ] Audio cache works.
[ ] React plays segment audio.
[ ] Active sentence highlights.
[ ] Next/previous work.
[ ] Progress saves and restores.
[ ] Basic filters work.
```

## Do not include in Phase 1

Do not build:

- full OCR,
- word-level highlighting,
- EPUB,
- cloud accounts,
- AI summarization,
- Marker/Surya plugin,
- page image correction UI,
- polished packaging.

## Known risks

### Chatterbox performance

If Chatterbox is too slow on the Mac:

- keep Chatterbox as premium/high-quality mode,
- add macOS system voice fallback,
- add cloud fallback later.

### Docling setup complexity

If Docling setup slows Phase 1:

- use PyMuPDF for Phase 1,
- add Docling in Phase 2.

### Arabic quality

If Chatterbox Arabic is not good enough:

- preserve architecture,
- add alternate Arabic TTS provider later.

## Phase 1 principle

Make one thin vertical slice work before expanding sideways.
