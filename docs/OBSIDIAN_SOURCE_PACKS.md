# Obsidian Source Packs

This document describes the source pack model introduced in the May 2026 architecture refinement.

---

## Why the Old Structure Was Confusing

The previous system created:

```
01 Sources/
  The Foundation_ Why a Divorce Ruling Could Get You Killed.pdf/   ← folder name included .pdf
    Conversations/   ← created empty
    Glossaries/      ← created empty
    Notes/           ← created empty
    PDF/             ← created empty
    Reading Map.md   ← created empty
  The Foundation_ Why a Divorce Ruling Could Get You Killed.pdf    ← source note outside folder
```

**Problems:**

1. Folder and note names included `.pdf` — ugly and confusing
2. Source hub note was **outside** the companion folder — looked like a hanging duplicate
3. All four subfolders + Reading Map were created eagerly even when empty
4. Source hub was mostly empty managed markers — not useful
5. `Seen in Sources` in universal notes was a bare link: `- [[Source.pdf]]` — no context
6. Universal term notes had empty `## Related` sections

---

## New Source Pack Model

```
01 Sources/
  The Foundation - Why a Divorce Ruling Could Get You Killed/    ← clean title, no .pdf
    The Foundation - Why a Divorce Ruling Could Get You Killed.md  ← source hub INSIDE folder
    Notes/            ← created only when a note is written
    Glossaries/       ← created only when a glossary is written
    Conversations/    ← created only when conversation is mirrored
    PDF/              ← created only when PDF is stored
    Reading Map.md    ← created only when real content exists

02 Knowledge/
  Terms/
    Fiqh.md           ← universal, reusable across PDFs
    Fatwa.md
    Mihna.md
  Concepts/
    Umayyad Caliphate.md
    Abbasid Caliphate.md
```

Projects v1 adds a project-local source hub without replacing the canonical
source pack model. Canonical reader sources can still live under `01 Sources`,
while project-owned views of those same sources live under:

```txt
03 Projects/{Project}/Sources/{Source Title}/{Source Title}.md
```

This keeps the reader/parser system stable while giving each project a clean,
navigable list of its own sources.

---

## Source Title Normalization

`clean_source_title(raw)` in `engine/storage/obsidian_workspace.py`:

| Input | Output |
|---|---|
| `The Foundation_ Why a Divorce Ruling Could Get You Killed.pdf` | `The Foundation - Why a Divorce Ruling Could Get You Killed` |
| `Al Tawhid.pdf` | `Al Tawhid` |
| `some_file_name_v2.pdf` | `some file name v2` |

Rules applied in order:
1. Strip trailing file extension (`.pdf`, `.epub`, `.docx`, etc.)
2. `_ ` (underscore-space) → ` - ` (common PDF filename convention for `: `)
3. Remaining `_` → spaces
4. Normalize whitespace

`safe_filename()` is applied afterward for path safety (strips `:`, `?`, etc.).

---

## Source Hub Note

The source hub lives **inside** the companion folder at:
```
01 Sources/{Clean Title}/{Clean Title}.md
```

Template at creation:

```markdown
---
type: source
source_type: pdf
status: reading
created_by: Zayn
zayn_document_id: doc_...
original_file_name: The Foundation_ Why a Divorce Ruling Could Get You Killed.pdf
source_file: PDF/The Foundation - Why a Divorce Ruling Could Get You Killed.pdf
tags:
  - source/pdf
  - zayn/source
---

# The Foundation - Why a Divorce Ruling Could Get You Killed

Original PDF: [[The Foundation - Why a Divorce Ruling Could Get You Killed.pdf]]

## Why This Source Matters

Zayn has not written a source overview yet.

## Main Argument

Zayn has not generated a full source summary yet.

## Notes From This Source

<!-- ZAYN:NOTES_CREATED_START -->
<!-- ZAYN:NOTES_CREATED_END -->

## Glossaries From This Source

<!-- ZAYN:GLOSSARIES_START -->
<!-- ZAYN:GLOSSARIES_END -->

## Knowledge Links

<!-- ZAYN:KNOWLEDGE_LINKS_START -->
<!-- ZAYN:KNOWLEDGE_LINKS_END -->

## Open Questions

<!-- ZAYN:QUESTIONS_START -->
<!-- ZAYN:QUESTIONS_END -->
```

**Key properties:**
- No empty Summary/Key Concepts markers at creation — replaced with human-readable placeholders
- No Reading Map link at creation — added only when a Reading Map is actually generated
- Managed sections for Notes, Glossaries, Knowledge Links, Questions — updated by Zayn automatically
- YAML `original_file_name` preserves the raw filename for reference

---

## Obsidian Link Resolution

`[[The Foundation - Why a Divorce Ruling Could Get You Killed]]` resolves correctly to the source hub note because Obsidian matches any `.md` file by title regardless of folder depth. Having the note inside its own folder does not break link resolution.

---

## Lazy Subfolder Creation

| Subfolder | Created when |
|---|---|
| `Notes/` | First source-local note is written |
| `Glossaries/` | First source-local glossary is written |
| `Conversations/` | First conversation is mirrored to Obsidian |
| `PDF/` | PDF file is explicitly stored in the source pack |
| `Reading Map.md` | User requests a reading map, or Zayn generates one with content |

Use `ensure_source_subfolder(companion_dir, name)` to create lazily in code.

The same lazy-folder rule applies to projects: `03 Projects/{Project}/Sources/`
is only created once a source is actually linked to the project, and project
notes/syntheses/questions folders are not created in v1.

---

## Source-Local Notes vs Universal Knowledge Notes

### Source-local notes

Explain something **specific to one PDF**. They link outward to universal concepts.

```
01 Sources/The Foundation - Why a Divorce Ruling Could Get You Killed/
  Notes/
    Religion-State Fusion Under the Umayyads and Early Abbasids.md
  Glossaries/
    Glossary - Scholarly Persecution Terms.md
```

These notes should link to universal notes:
```markdown
The Umayyad state used [[Fiqh]] as a tool of political control through [[Bay'a]] oaths.
```

### Universal knowledge notes

Explain concepts, terms, and people that appear **across multiple PDFs**.

```
02 Knowledge/
  Terms/
    Fiqh.md        ← Islamic jurisprudence — referenced by many sources
    Fatwa.md
    Bay'a.md
  Concepts/
    Umayyad Caliphate.md
    Abbasid Caliphate.md
  People/
    Ibn Hanbal.md
```

**Rule:** Only promote a note to `02 Knowledge` if the concept is durable and will appear in multiple sources. Source-specific analysis belongs in `Notes/`.

---

## Seen in Sources — Descriptive Entries

Old (bare link):
```markdown
## Seen in Sources

<!-- ZAYN:SEEN_IN_SOURCES_START -->
- [[The Foundation_ Why a Divorce Ruling Could Get You Killed.pdf]]
<!-- ZAYN:SEEN_IN_SOURCES_END -->
```

New (descriptive):
```markdown
## Seen in Sources

<!-- ZAYN:SEEN_IN_SOURCES_START -->
- [[The Foundation - Why a Divorce Ruling Could Get You Killed]] — fiqh appears as a legal-religious authority concept tied to rulings, allegiance, and political legitimacy.
<!-- ZAYN:SEEN_IN_SOURCES_END -->
```

Rules:
- Always use clean source title (no `.pdf`)
- Link to the source hub note
- Include a short description of how the term appears in that source
- Do not duplicate — `append_link_to_managed_section()` skips entries already present

---

## Empty Section Hiding

Do not create empty sections. At creation time, seed notes omit:
- `## Related` (only added when related notes exist)
- Summary/Key Concepts managed markers in the source hub (replaced with human text)

Sections are added only when content exists.

---

## Knowledge Links in Source Hub

When `apply_weave_plan()` creates a universal seed note, it updates the source hub's `Knowledge Links` section:

```markdown
## Knowledge Links

<!-- ZAYN:KNOWLEDGE_LINKS_START -->
- [[Fiqh]]
- [[Bay'a]]
- [[Mihna]]
- [[Umayyad Caliphate]]
<!-- ZAYN:KNOWLEDGE_LINKS_END -->
```

This makes the source hub a useful graph hub — you can navigate from the PDF to all concepts it contributed to.

---

## Reading Map

The Reading Map is **not created by default**.

Create it only when:
- The user explicitly requests a reading map
- Zayn has generated meaningful reading-map content
- Knowledge Weaving produces a `reading_map` note type

When created:
```
01 Sources/{Source Title}/Reading Map.md
```

Template:
```markdown
# Reading Map - {Source Title}

Source: [[{Source Title}]]

## Structure

## Main Thread

## Key Terms

## Key Concepts

## Notes Created

## Questions to Explore
```

---

## Migration from Old Structure

Old structure remains untouched. Zayn will NOT automatically migrate or delete existing notes.

**Automatic behavior:**
- New documents always use the new `01 Sources/` source pack structure
- `_source_note_excerpts()` looks for source hub inside folder first, then falls back to old sibling and old `Documents/` paths
- `delete_document_workspace()` cleans both new companion folder and old sibling/Documents structures

**Manual migration (optional):**
1. For each old document under `01 Sources/{Title}.pdf/` and `01 Sources/{Title}.pdf`:
   - Create a new `01 Sources/{Clean Title}/` folder
   - Move `Source.md` content to `01 Sources/{Clean Title}/{Clean Title}.md`
   - Move subfolders into the new companion folder
   - Update links from `[[Source.pdf]]` to `[[{Clean Title}]]`
2. Delete the old `.pdf` folder and sibling note after confirming migration

---

## File Map

| File | Role |
|---|---|
| `engine/storage/obsidian_workspace.py` | `clean_source_title()`, `document_workspace_dir()`, `source_note_path()`, `ensure_document_workspace()`, `ensure_source_subfolder()`, `delete_document_workspace()` |
| `engine/knowledge_weaving/vault_index.py` | `document_folder_title()` — uses `clean_source_title` |
| `engine/knowledge_weaving/obsidian_writer.py` | `apply_managed_updates()`, `append_link_to_managed_section()` |
| `engine/knowledge_weaving/service.py` | `_source_note_excerpts()`, `apply_weave_plan()` — clean titles, descriptive context, Knowledge Links update |
| `engine/knowledge_weaving/note_templates.py` | Seed notes without empty Related sections |
| `engine/knowledge_weaving/prompt_builder.py` | Rules 16–22: clean titles, inside-folder paths, no empty sections |
