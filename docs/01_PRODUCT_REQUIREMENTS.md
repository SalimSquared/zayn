# 01 — KalamReader Product Requirements

## Product vision

KalamReader is a local-first Mac desktop app that lets a user import PDFs, books, lecture notes, scanned documents, Arabic/English texts, and other reading materials, then listen to them with high-quality text-to-speech while seeing synchronized sentence highlighting.

It is inspired by NaturalReader, but built for more control, lower cost, privacy, and extensibility.

The app should eventually support:

- clean PDF/document reading,
- OCR for scanned or messy PDFs,
- Arabic and English document handling,
- Chatterbox TTS voices,
- local audio caching,
- NaturalReader-style filters,
- margin-based page exclusion,
- synchronized sentence highlighting,
- pronunciation dictionaries,
- document library and reading progress,
- optional AI cleanup for difficult OCR/layout cases.

## User profile and use cases

The primary user is an intense student/researcher who reads:

- textbook PDFs,
- scanned books,
- Islamic/Arabic material,
- academic papers,
- lecture notes,
- essays,
- long research documents,
- books that may have headers, footers, page numbers, citations, footnotes, tables, captions, and images.

The user wants to listen while studying, moving, or reviewing material. They need the reader to skip annoying academic clutter and preserve the actual meaning of the text.

## Product category

KalamReader is a hybrid of:

```txt
NaturalReader
  + local OCR/document intelligence
  + local/high-quality TTS
  + study-reader controls
  + document cleanup pipeline
```

It should not become a bloated note-taking app. Its first identity is:

```txt
A clean, local, controllable document-to-speech reader.
```

## Core user flow

```txt
1. User opens KalamReader.
2. User imports a PDF/TXT.
3. App stores the original document locally.
4. App extracts pages, blocks, paragraphs, and sentences.
5. App detects likely headers, footers, page numbers, captions, tables, and formulas.
6. User chooses filters/margins if needed.
7. App creates a clean reading stream.
8. User presses Play.
9. App generates/caches Chatterbox audio segment by segment.
10. App highlights the current sentence while audio plays.
11. User pauses, skips, changes speed, changes voice, or resumes later.
```

## Must-have MVP features

### 1. Import documents

MVP support:

- PDF
- TXT

Later:

- DOCX
- EPUB
- HTML
- images
- scanned PDFs
- Arabic books with OCR

### 2. Document library

The app needs a persistent library with:

- title,
- import date,
- last opened,
- reading progress,
- parse status,
- file type,
- page count,
- language hint.

### 3. Text extraction

MVP extraction:

- PyMuPDF for clean/selectable PDFs.
- Docling for richer parsing if easy to integrate early.

The extraction must create structured data:

```txt
Document
  Page
    Block
      Paragraph
        Sentence
```

Never store only one giant text blob.

### 4. Chatterbox TTS playback

MVP TTS:

- Chatterbox local TTS.
- Generate per sentence or short paragraph.
- Cache generated audio locally.
- Reuse cache when text/voice/settings are unchanged.

### 5. Sentence highlighting

MVP sync:

- highlight active sentence while audio plays.
- scroll active sentence into view.
- progress persists between sessions.

### 6. Playback controls

MVP controls:

- play/pause,
- next sentence,
- previous sentence,
- speed,
- voice/profile selection,
- resume from last position.

### 7. Local settings

Per-document settings:

- selected voice,
- speed,
- filters,
- margins,
- parser choice,
- language hint.

Global settings:

- default voice,
- default speed,
- storage path,
- model path.

## NaturalReader-inspired features to replicate

### Text filters

User can skip:

- round brackets,
- square brackets,
- curly brackets,
- URLs,
- superscripts/subscripts,
- vertical text,
- citations,
- headers,
- footers,
- page numbers,
- footnotes,
- figure captions,
- table captions,
- formulas,
- tables.

### Margins

User can set top/bottom/left/right margins so the app ignores text outside the selected readable region.

This is essential for skipping page numbers, headers, running titles, side notes, and footers.

### AI/layout filter

Eventually, the app should classify blocks as:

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
```

Then the user decides which classes are read aloud.

## Non-goals for MVP

Do not build these first:

- word-level highlighting,
- full EPUB support,
- cloud sync,
- mobile app,
- multi-user accounts,
- AI summarization,
- advanced note-taking,
- perfect OCR for every book,
- complex plugin marketplace,
- massive settings system.

These can come later.

## UX quality bar

KalamReader should feel:

- calm,
- serious,
- fast,
- private,
- clean,
- study-oriented,
- not corporate,
- not toy-like.

The app should not overwhelm the user with technical OCR details during normal reading. Advanced OCR controls can live in a side panel.

## Product success criteria

Phase 1 success:

```txt
User imports a clean PDF, presses play, hears Chatterbox audio, sees sentence highlighting, and resumes later.
```

Phase 2 success:

```txt
User can comfortably listen to textbook/lecture PDFs without page numbers, headers, URLs, and bracketed citations being read aloud.
```

Phase 3 success:

```txt
User can import difficult scanned or Arabic PDFs and get a usable, inspectable reading stream with manual correction options.
```
