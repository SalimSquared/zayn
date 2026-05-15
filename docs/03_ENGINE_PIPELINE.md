# 03 — KalamReader Engine Pipeline

## Core idea

The engine converts messy documents into a clean, controllable reading stream.

The pipeline is:

```txt
Import
  → Detect
  → Parse/OCR
  → Normalize blocks
  → Classify layout
  → Apply margins
  → Apply skip filters
  → Apply pronunciation rules
  → Segment into sentences
  → Generate/cache TTS
  → Serve audio + sync metadata
```

## Pipeline overview

```txt
[Original PDF/TXT]
      ↓
[Document Import Service]
      ↓
[Document Type Detector]
      ↓
[Parser Router]
      ├── PyMuPDF fast path
      ├── Docling full parse path
      └── optional Marker/Surya adapter
      ↓
[Canonical Block JSON]
      ↓
[Layout Classifier]
      ↓
[Filter Engine]
      ↓
[Sentence Segmenter]
      ↓
[TTS Queue]
      ↓
[Chatterbox Audio Cache]
      ↓
[Reader Playback API]
```

## Canonical document representation

Every parser must output the same internal shape.

```python
class ParsedDocument:
    document_id: str
    pages: list[ParsedPage]

class ParsedPage:
    page_number: int
    width: float
    height: float
    blocks: list[ParsedBlock]

class ParsedBlock:
    id: str
    page_number: int
    text: str
    block_type: str
    bbox: tuple[float, float, float, float] | None
    reading_order: int
    confidence: float | None
    metadata: dict
```

Allowed block types:

```txt
body_text
heading
header
footer
page_number
footnote
figure
figure_caption
table
table_caption
formula
image
sidebar
vertical_text
unknown
```

## Parser routing

### Fast path: PyMuPDF

Use PyMuPDF when:

- PDF has selectable text,
- extraction is clean,
- layout is simple enough,
- speed matters.

Detection ideas:

```txt
text length per page is high
ratio of printable characters is high
low weird-character count
reasonable block count
```

### Full parse path: Docling

Use Docling when:

- PDF is complex,
- layout matters,
- multi-column reading order is needed,
- document has tables/figures/formulas,
- scanned pages may need OCR,
- Arabic/mixed language needs better handling.

### Optional power path: Marker/Surya

Use optional adapter only when:

- user explicitly enables power OCR mode,
- Docling output is poor,
- personal/local usage is acceptable,
- licensing implications are understood.

Do not make Marker/Surya a hard dependency of the core app.

## Extraction quality scoring

After extracting, score the result.

Possible metrics:

```txt
characters_extracted
printable_character_ratio
weird_unicode_ratio
average_words_per_page
block_count
median_line_length
repeated_header_candidates
language_confidence
ocr_confidence
```

Example decision:

```python
if chars_per_page < 100:
    mark page as likely_scanned

if weird_unicode_ratio > 0.15:
    mark page as extraction_suspicious

if block_count == 1 and page has many visual regions:
    mark layout_suspicious
```

## Header/footer detection

Headers and footers are not just top/bottom text. They are repeated page artifacts.

Algorithm:

```txt
For each page:
  collect blocks in top 10% of page
  collect blocks in bottom 10% of page

Normalize text:
  lowercase
  remove digits
  remove punctuation
  collapse whitespace

Compare across pages:
  if normalized text repeats or nearly repeats on many pages,
  mark as header/footer.
```

Also detect page numbers:

```txt
block is near bottom or top
text is only digits/roman numerals
text is short
position is consistent across pages
```

## Margin filtering

Each document can have margins:

```json
{
  "top": 0,
  "bottom": 0,
  "left": 0,
  "right": 0
}
```

Values are percentages.

A block is skipped if its bbox is outside the readable rectangle.

```python
def is_inside_reading_area(bbox, page_width, page_height, margins):
    x0, y0, x1, y1 = bbox
    left = page_width * margins["left"] / 100
    right = page_width * (1 - margins["right"] / 100)
    top = page_height * margins["top"] / 100
    bottom = page_height * (1 - margins["bottom"] / 100)

    return x0 >= left and x1 <= right and y0 >= top and y1 <= bottom
```

## Text skip filters

Filters must be configurable and reversible.

### Filter examples

Round brackets:

```regex
\([^()]*\)
```

Square brackets:

```regex
\[[^\[\]]*\]
```

Curly brackets:

```regex
\{[^{}]*\}
```

URLs:

```regex
https?:\/\/\S+|www\.\S+
```

Citations:

```regex
\((?:[A-Z][A-Za-z\-]+(?: et al\.)?,?\s+\d{4}[a-z]?)\)
```

Be careful: citation filters should be optional because parentheses may contain important explanations.

## Layout skip filters

User can skip block types:

```txt
headers
footers
page_numbers
footnotes
figures
figure_captions
tables
table_captions
formulas
images
vertical_text
```

The filter engine should never delete original blocks. It marks whether a block participates in the reading stream.

```python
block.is_skipped = True
block.skip_reason = "user_filter:figure_caption"
```

## Reading stream creation

After filtering:

```txt
Keep only readable blocks.
Sort by page number and reading order.
Merge blocks into paragraphs where appropriate.
Split into sentences.
Create segments.
```

Segments are the unit of TTS and highlighting.

```python
class Segment:
    id: str
    document_id: str
    page_id: str
    block_id: str
    paragraph_index: int
    sentence_index: int
    original_text: str
    clean_text: str
    display_text: str
    language: str
```

## Sentence segmentation

MVP:

- use simple English regex/pysbd/spaCy.
- keep fallback regex for installation simplicity.

Later:

- Arabic sentence segmentation,
- multilingual segmentation,
- abbreviation-aware segmentation,
- Quran/Hadith/classical text special cases if needed.

Important: do not create tiny useless audio chunks. Merge very short sentences when natural.

Suggested rules:

```txt
Ideal segment length: 80–350 characters.
Minimum: 20 characters unless heading.
Maximum: 700 characters.
```

If a sentence is too long, split by semicolon, colon, em dash, or comma boundaries.

## Pronunciation rules

Pronunciation rules modify only the TTS text, not the displayed text.

Example:

```txt
Displayed: SGLT1 transports glucose with Na+.
Spoken: S G L T one transports glucose with sodium ion.
```

Rule structure:

```json
{
  "pattern": "Na+",
  "replacement": "sodium ion",
  "scope": "global",
  "case_sensitive": false
}
```

## Chatterbox TTS generation

TTS input should be clean, short, and stable.

```txt
segment.clean_text
  → apply pronunciation rules
  → generate cache key
  → check audio cache
  → generate if missing
  → save file
  → record duration
```

Cache key:

```txt
sha256(
  segment.clean_text
  + voice_profile_id
  + tts_engine
  + model_version
  + speed
  + exaggeration
  + cfg_weight
  + pronunciation_rules_version
)
```

## Audio output format

Start with WAV if easiest for Chatterbox.

Then add conversion to:

- MP3 for compatibility,
- Opus for efficient storage,
- M4A later if needed.

Do not block MVP on perfect encoding.

## Prebuffering

When playing segment N:

```txt
ensure audio for N exists
start generating N+1
start generating N+2
start generating N+3
```

Prebuffer count should be configurable.

## Progress tracking

Persist:

```txt
document_id
current_segment_id
current_time_ms
updated_at
```

Sentence-level progress is enough for MVP.

## OCR correction UI support

The engine should retain coordinates so frontend can later show:

```txt
page image on left
extracted blocks on right
click text → highlight original page region
```

This requires:

- page image rendering,
- bbox preservation,
- block IDs,
- block-level skip/correction state.

## Pipeline outputs

The document engine should save:

```txt
original file
parsed canonical JSON
database rows
rendered page images if available
segments
filter metadata
```

This makes debugging much easier.

## Logging

Log every stage:

```txt
import started
parser selected
pages parsed
blocks extracted
headers detected
filters applied
segments created
tts cache hit/miss
audio generated
```

Do not hide failures.
