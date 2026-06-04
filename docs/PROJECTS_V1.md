# Zayn Projects v1

Zayn Projects are scoped research workspaces. They are inspired by ChatGPT and Claude projects, but designed around Zayn's local reader and Obsidian source graph.

Projects v1 creates the foundation: project metadata, project instructions, project-owned sources, a clean Obsidian project workspace, and a first project chat/context layer.

## Project, Source, And Knowledge

A project is the research container: its purpose, instructions, sources, and future working memory.

A source is an imported PDF or pasted-text document. Sources remain normal Zayn documents so the reader, TTS, parser, conversations, and Knowledge Weaving continue to work.

Knowledge is the durable Obsidian layer where concepts, claims, questions, and source-grounded notes can live after the user creates them.

Projects v1 keeps these layers separate:

- project metadata lives in App Support,
- reader/parser data lives in the existing document system,
- project workspaces live in `03 Projects`,
- canonical source packs can still live in `01 Sources`,
- reusable knowledge can still live in `02 Knowledge`.

## Project Creation Flow

The v1 flow is:

1. Create a project name.
2. Optionally add starting PDFs or pasted-text sources.
3. Review light source intake.
4. Explain what the project should help with.
5. Choose an instruction mode.
6. Preview or edit instructions.
7. Save/finalize the project workspace.

The UI starts from the `Projects` entry in the sidebar.

## Instruction Modes

Generated instructions use the user's project explanation plus light source intake. If the configured assistant LLM is unavailable, Zayn uses a deterministic local template so project creation still works.

Generated instructions include:

- Project Purpose
- Intended Output
- How Zayn Should Help
- How Zayn Should Use Sources
- How Zayn Should Answer Questions
- How Zayn Should Create Obsidian Notes
- Important Distinctions to Preserve
- Things to Avoid
- Preferred Outputs
- Memory Update Rules
- Source-Grounding Rules

Exact custom instructions are saved as the user wrote them. Zayn wraps them under `# Instructions` and `## User-Provided Instructions`, but it does not rewrite the body text.

## Local Storage

Project metadata is stored locally:

```txt
~/Library/Application Support/com.zayn/data/projects/projects.json
```

The store supports:

- create project
- list projects
- get project
- update project
- archive project
- add source/document to project
- remove source/document from project
- update purpose
- update instructions
- update active question
- update source roles

Delete is archive-only in v1 to avoid accidental data loss.

Runtime project JSON should not be committed.

## Obsidian Folder Structure

When Obsidian writing is enabled, a project workspace is created at:

```txt
03 Projects/{Project Title}/
  Project.md
  Instructions.md
  Sources.md
  Working Memory.md
```

Zayn does not create empty future folders like `Notes`, `Syntheses`, `Questions`, `Outputs`, `Conversations`, or `Tasks.md`.

If sources are added, Zayn lazily creates:

```txt
03 Projects/{Project Title}/Sources/{Source Title}/
  {Source Title}.md
  PDF/{Source Title}.pdf
```

The visible source folder name is cleaned so it does not include `.pdf`; only the actual copied PDF file keeps the extension.

## Project-Owned Sources

Initial project sources default to the `core` role. A project source note includes:

- source title
- source type
- project title and project ID
- linked Zayn document ID
- original filename
- page count when known
- source role
- a link back to the project
- managed sections for notes and knowledge links

`Sources.md` indexes linked sources using managed sections. User edits outside those sections are preserved.

## Source Intake

Each linked source stores a light intake summary:

- title
- original filename
- source type
- file type
- page count if known
- detected author when safely available
- parser/import status
- segment count
- rough topic
- obvious key terms
- short description from already parsed text when available
- linked document ID
- source note paths

This intake is cheap. It does not require full OCR, full parsing, or a network call.

## Working Memory.md

`Working Memory.md` is project-specific. It is separate from Salim's global personal context and separate from learning profiles.

In v1 it is a scaffold with sections for:

- Project Brief
- Current Understanding
- Key Distinctions
- Important Claims
- Open Questions
- Decisions Made
- Source Roles
- Terms / Concepts to Track
- Cautions

Project memory proposals are explicit and review-based. Accepted proposals sync into managed sections of `Working Memory.md`; rejected proposals do not affect memory.

## Project Chat

Project Chat lets Zayn answer inside the project using:

- Project.md
- Instructions.md
- Sources.md
- Working Memory.md
- accepted structured project memory
- project-owned source notes/glossaries
- parsed segments from linked documents
- relevant `02 Knowledge` notes
- recent project conversation history

Document-scoped chat remains separate.

## Active Question, Source Roles, And Project Map

Projects can store an active question. It is shown in the project hub, synced into `Project.md`, and included in project chat retrieval.

Project source roles can be edited in the project hub and are mirrored to `Sources.md`.

`Project Map.md` is created only after the user previews and applies a map. It is not created as an empty placeholder.

## What V1 Does

Projects v1:

- creates local project records,
- normalizes safe human-readable project paths,
- creates a clean Obsidian project workspace,
- links existing/imported documents to projects,
- creates project-local source packs when sources exist,
- generates project instructions or saves exact custom instructions,
- exposes project list, wizard, and project view in the frontend,
- supports project-scoped chat,
- supports explicit project memory proposals and Working Memory sync,
- supports active question and source role editing,
- supports Project Map preview/apply,
- supports light project tools for Summarize State and Trace Term,
- leaves existing document import, TTS, Knowledge Weaving, and source packs intact.

## What V1 Does Not Yet Do

Projects v1 does not yet:

- create cross-source syntheses,
- compare sources,
- find tensions or contradictions,
- create synthesis notes automatically,
- migrate or clean existing Obsidian vault clutter.

## Future Roadmap

The next project missions should add:

1. project-aware Knowledge Weaving destinations,
2. cross-source comparison,
3. contradiction and tension finding,
4. project syntheses and claim maps,
5. source gap tracking,
6. context packs for large projects.

## Project Chat Roadmap

Later project missions can add:

- cross-source comparison tools,
- project synthesis notes,
- source gap tracking,
- contradiction and claim tracing.
