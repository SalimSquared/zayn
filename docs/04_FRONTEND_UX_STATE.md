# 04 — KalamReader Frontend UX and State Management

## UX goal

KalamReader should feel like a polished local study reader.

The user should experience:

```txt
I imported a document.
The text appeared cleanly.
I pressed play.
The voice started.
The sentence highlighted.
I could skip annoying text.
I could resume later.
```

The UI should hide complexity until the user needs it.

## Main layout

```txt
┌──────────────────────────────────────────────────────────┐
│ Top Bar: KalamReader | Import | Search | Settings         │
├───────────────┬───────────────────────────┬──────────────┤
│ Library       │ Reader View                │ Controls     │
│ Sidebar       │                           │ Panel        │
│               │ active sentence highlight │              │
│ Recent docs   │ paragraphs                 │ Voice        │
│ Progress      │ page markers               │ Filters      │
│ Status        │                           │ Margins      │
│               │                           │ OCR          │
├───────────────┴───────────────────────────┴──────────────┤
│ Playback Bar: Prev | Play/Pause | Next | Speed | Progress │
└──────────────────────────────────────────────────────────┘
```

## Essential screens

### 1. Library screen

Shows imported documents:

- title,
- file type,
- progress,
- last opened,
- extraction status,
- parse warnings.

Statuses:

```txt
Ready
Extracting
Needs OCR
Failed
Generating Audio
```

### 2. Reader screen

Displays document as paragraphs and sentences.

Each sentence has:

- `segmentId`,
- `paragraphId`,
- `pageNumber`,
- text,
- active/inactive state,
- audio status.

### 3. Filter panel

NaturalReader-inspired toggles:

```txt
Skip Text
  Round brackets
  Square brackets
  Curly brackets
  URLs
  Superscripts/subscripts
  Citations

Layout Filter
  Headers
  Footers
  Page numbers
  Footnotes
  Figure captions
  Tables
  Table captions
  Formulas
  Images

Margins
  Top
  Bottom
  Left
  Right
```

### 4. Voice panel

Controls:

- voice profile,
- language,
- speed,
- Chatterbox exaggeration,
- Chatterbox CFG weight,
- reference voice clip later.

### 5. OCR inspection screen later

Split view:

```txt
Left: page image
Right: extracted blocks / reading stream
```

Features:

- click block,
- mark as skipped,
- edit text,
- re-run filters,
- regenerate affected audio.

## Frontend state model

Use Zustand or another simple store.

### Document store

```ts
type DocumentSummary = {
  id: string;
  title: string;
  fileType: string;
  pageCount?: number;
  extractionStatus: "pending" | "running" | "ready" | "failed";
  lastOpenedAt?: string;
  progressPercent?: number;
};

type DocumentStore = {
  documents: DocumentSummary[];
  activeDocumentId: string | null;
  loadDocuments: () => Promise<void>;
  openDocument: (id: string) => Promise<void>;
  importDocument: (file: File) => Promise<void>;
};
```

### Segment store

```ts
type Segment = {
  id: string;
  documentId: string;
  pageNumber: number;
  blockId?: string;
  paragraphIndex: number;
  sentenceIndex: number;
  displayText: string;
  cleanText?: string;
  language?: string;
  audioStatus: "missing" | "queued" | "ready" | "error";
  audioUrl?: string;
  durationMs?: number;
};

type SegmentStore = {
  segments: Segment[];
  loadSegments: (documentId: string) => Promise<void>;
  updateSegmentAudioStatus: (segmentId: string, status: string) => void;
};
```

### Player store

```ts
type PlayerState = {
  documentId: string | null;
  currentSegmentId: string | null;
  isPlaying: boolean;
  playbackRate: number;
  queue: string[];
  currentTimeMs: number;
  bufferedSegmentIds: string[];
  error?: string;

  play: () => Promise<void>;
  pause: () => void;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  setPlaybackRate: (rate: number) => void;
};
```

### Settings store

```ts
type ReaderSettings = {
  voiceProfileId: string;
  playbackRate: number;
  filters: {
    roundBrackets: boolean;
    squareBrackets: boolean;
    curlyBrackets: boolean;
    urls: boolean;
    citations: boolean;
    headers: boolean;
    footers: boolean;
    pageNumbers: boolean;
    footnotes: boolean;
    figureCaptions: boolean;
    tables: boolean;
    formulas: boolean;
  };
  margins: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
};
```

## Playback behavior

### Sentence-level sync

MVP sync is simple:

```txt
audio for segment N starts
  → activeSegmentId = N

audio for segment N ends
  → activeSegmentId = N+1
  → play segment N+1
```

### Frontend audio flow

```ts
async function playSegment(segmentId: string) {
  setActiveSegment(segmentId);

  const audioInfo = await api.ensureSegmentAudio(segmentId);
  const audio = new Audio(audioInfo.url);

  audio.playbackRate = player.playbackRate;
  audio.onended = () => playNextSegment();

  audio.play();
}
```

### Prebuffering

When segment N starts:

```txt
request generation for N+1
request generation for N+2
request generation for N+3
```

This should happen in backend or frontend-triggered background calls.

## Highlight behavior

Sentence component:

```tsx
<span
  data-segment-id={segment.id}
  className={segment.id === activeSegmentId ? "active-sentence" : ""}
>
  {segment.displayText}
</span>
```

Active sentence styles:

- subtle highlighted background,
- readable contrast,
- smooth transition,
- no aggressive flashing.

When active sentence changes:

```txt
scrollIntoView({ block: "center", behavior: "smooth" })
```

But avoid over-scrolling if user is manually selecting text.

## Reader rendering

Group segments by paragraph:

```txt
Paragraph 1
  Segment 1
  Segment 2
  Segment 3

Paragraph 2
  Segment 4
  Segment 5
```

Add page markers:

```txt
--- Page 10 ---
```

Optional later:

- original PDF page view,
- side-by-side source and clean stream.

## API client

All frontend calls go through a typed API client.

```ts
const API_BASE = "http://127.0.0.1:8765";

export async function getDocuments() {}
export async function importDocument(file: File) {}
export async function getSegments(documentId: string) {}
export async function ensureSegmentAudio(segmentId: string) {}
export async function saveProgress(payload: ProgressPayload) {}
```

Avoid scattering `fetch()` everywhere.

## Error states

Frontend must show:

- failed import,
- failed parse,
- failed TTS generation,
- missing backend,
- model not installed,
- unsupported file,
- empty extraction.

Use helpful messages.

Bad:

```txt
Error occurred.
```

Good:

```txt
KalamReader could not extract readable text from this PDF. Try OCR mode.
```

## Loading states

Show progress for:

- importing,
- extracting,
- segmenting,
- generating first audio,
- prebuffering.

The first audio generation may take time, so tell the user what is happening.

## Keyboard shortcuts

Eventually:

```txt
Space: play/pause
Right arrow: next sentence
Left arrow: previous sentence
Cmd+O: import
Cmd+F: search
+ / -: speed up/down
```

## Accessibility

Use semantic HTML:

- buttons for controls,
- readable focus states,
- keyboard support,
- ARIA labels where useful.

## Design style

Visual direction:

- calm,
- study-focused,
- soft panels,
- readable typography,
- not flashy,
- not corporate SaaS.

Avoid overbuilding animation early.

## Important frontend rule

The frontend should never parse PDFs, perform OCR, or call Chatterbox directly.

Frontend requests backend services and renders the result.
