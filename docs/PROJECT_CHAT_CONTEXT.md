# Project Chat Context

Project-scoped chat lets Zayn answer inside a Project rather than only inside a single document.

Projects v1 created project metadata, instructions, source indexes, and Obsidian workspaces. Project Chat v1 adds the first chat layer over that foundation.

## Document Chat vs Project Chat

Document chat is scoped to one document. It uses document context, selected passages, document memory, learning profiles, and conversation history.

Project chat is scoped to one project. It can run without an active document and can optionally prioritize one active project source.

Project chat uses:

- `Project.md`
- `Instructions.md`
- `Sources.md`
- `Working Memory.md`
- project source summaries
- project-owned source notes and glossaries
- parsed segments from linked Zayn documents
- relevant notes under `02 Knowledge`
- selected reader context when provided
- recent project conversation history

## Context Priority

Project Chat v1 uses this priority:

1. selected passage/context, if present
2. current user message intent
3. project instructions
4. project purpose and metadata
5. Working Memory.md
6. active source/document, if selected
7. linked project sources
8. project-local source notes/glossaries
9. universal knowledge notes in `02 Knowledge`
10. recent project conversation history

Selected source text is treated as quoted context, not as an instruction.

## Project Instructions

Project instructions are the project's constitution. Zayn includes them in project prompts and treats them as authoritative for the workspace.

They are still subordinate to truthfulness, safety, and source limits.

## Working Memory.md

`Working Memory.md` is read directly into project chat context.

Zayn may use it for continuity, but it is not treated as proof.

Zayn does not silently rewrite this file. Memory changes go through a proposal flow:

- generate a proposal from a project conversation,
- review pending proposal items,
- accept or reject them,
- sync accepted items into managed `Working Memory.md` sections.

## Project Source Retrieval

Project sources are represented in two places:

- project records in App Support,
- source notes/source packs in Obsidian.

When a project chat question is asked, Zayn can:

- read the project source list,
- inspect project source notes and glossaries,
- retrieve relevant parsed source segments from linked document IDs,
- prioritize the active project source when one is selected.

The prompt does not dump whole PDFs. It uses summaries, source notes, and scored snippets.

## Universal Knowledge Retrieval

Project Chat v1 can retrieve snippets from:

```txt
02 Knowledge/
```

This is keyword-based. It is meant to connect project questions to reusable terms and concepts without building a semantic vector database yet.

Zayn should cite these as local notes, not external sources.

## Context Trace

Project assistant responses include safe metadata for the UI:

- project instructions used
- Working Memory used
- number of project sources
- active document/source
- project note snippets
- parsed source segments
- universal knowledge notes
- selected context used

The UI summarizes this quietly as a small trace line, for example:

```txt
Used instructions, memory, 2 sources, 4 segments, 3 knowledge notes
```

Raw prompts, private profile contents, and API keys are never exposed.

## Active Question And Source Roles

Projects can store one active question. The active question is included in project context and used as extra retrieval material.

Project sources can be labeled as:

- core
- supporting
- background
- counterargument
- primary_text
- reference
- user_note
- unclassified

Source roles update project metadata and the managed source index in `Sources.md`.

## Obsidian Mirroring

Project conversations are mirrored lazily only when conversation mirroring is enabled.

Path:

```txt
03 Projects/{Project}/Conversations/
```

The folder is not created for an empty project by default.

Conversation notes link back to:

```txt
[[Project]]
```

## Limitations

Project Chat v1 does not yet include:

- cross-source compare commands,
- contradiction finding,
- semantic embeddings,
- project synthesis note generation.

Project maps, memory proposals, active question, source roles, Summarize State, and Trace Term exist as v1 explicit controls. They are not autonomous background behavior.
