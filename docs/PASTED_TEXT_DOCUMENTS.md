# Pasted Text Documents

Zayn can import pasted text as a first-class readable source. This is for
articles, lecture notes, copied book excerpts, essays, and other text the user
does not have as a PDF.

## User Flow

From the library rail:

1. Click `Import Text`.
2. Paste or edit the text.
3. Optionally add a title.
4. Confirm.

Zayn then opens the text in the reader. Pasted-text documents support the same
core workspace behavior as PDFs:

- reader rendering
- segment selection and highlighting
- Azure Ollie segment TTS
- Zayn chat and document context
- search
- notes, artifacts, bookmarks, miss lists, tasks, and Knowledge Weaving
- Obsidian source workspace creation
- delete/remove from the library

## Storage

Original pasted text is stored locally:

```text
~/Library/Application Support/com.zayn/data/documents/text/{document_id}.txt
```

Zayn also generates the normal extracted JSON shape:

```text
document -> pages -> blocks -> segments
```

That JSON lives beside PDF extraction output:

```text
~/Library/Application Support/com.zayn/data/documents/extracted_json/{document_id}.json
```

The `parser` value is `pasted_text`, and `source_kind` is `text`.

## Markdown And Chat Formatting

Pasted text often comes from Gemini, ChatGPT, Google Docs, Markdown notes, or
web pages. Zayn treats common copied formatting as structure, not as words to
read aloud:

- `# Heading` becomes a heading-like text block without the `#`
- `**bold**`, `*italic*`, and inline code marks lose their wrapping symbols
- bullets and right-facing arrows become clean standalone lines
- Markdown links keep the visible label and drop the raw URL wrapper
- simple Markdown table rows become readable cell text
- horizontal rules and code fences are skipped

The original pasted source remains saved in the `.txt` file for editing, but
the reader and TTS stream use the cleaned version so Ollie does not read
asterisks, hashtags, or arrow symbols as clutter.

## Editing

Only pasted-text documents expose `Edit Text` in the reader header.

Editing regenerates the reading stream, rebuilds the document search index, and
keeps the same document ID. Existing conversations and notes remain attached to
the document, but old segment IDs may no longer point to the same text if the
source is heavily rewritten.

## What Pasted Text Does Not Use

Pasted text does not use PDF page previews, margin cropping, Docling, PyMuPDF,
or Mistral OCR. If the user wants to change the source, they use `Edit Text`.

## Obsidian

Obsidian receives a clean source note for the pasted text just like it does for
PDFs, but without fake PDF links. Internal parser JSON and raw app state remain
outside the vault.

## Safety

- empty text is rejected
- extremely large pasted text is rejected by the import limit
- non-text PDF parser actions return a helpful error
- deleting a pasted-text document removes the source `.txt`, extracted JSON,
  local workspace state, and generated audio cache for that document
