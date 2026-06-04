# Zayn Projects

Zayn Projects are scoped research workspaces. They are meant to feel similar in spirit to ChatGPT or Claude projects, but with an Obsidian-native structure.

Projects v1 is deliberately foundational. It creates a project, links starting sources, saves project-specific instructions, and mirrors a clean project workspace into Obsidian. It does not yet add full project chat, long-term project memory, or cross-source reasoning.

## What A Project Contains

Each project has:

- a project name and slug
- an optional description
- a raw purpose statement from the user
- project-specific instructions
- linked Zayn source IDs
- light source intake summaries
- local JSON metadata in App Support
- an Obsidian project workspace

Project context is separate from global personal context and learning profiles:

- `working_with_salim.md` describes Salim generally.
- `deeplearning.md` and `academicstudy.md` describe learning lenses.
- project instructions describe one scoped research/workspace environment.

## Local Storage

Project metadata is stored locally:

```txt
~/Library/Application Support/com.zayn/data/projects/projects.json
```

Uploaded PDFs and pasted text remain normal Zayn documents in local App Support storage. Projects also create a project-local source hub inside the project workspace when a source is added.

Runtime project JSON is local app data and should not be committed.

## Title And Path Normalization

Project titles stay human-readable. Zayn normalizes titles by collapsing excessive whitespace, removing path-dangerous characters, preventing path traversal, avoiding reserved names, and appending a numeric suffix for duplicate titles.

Example:

```txt
Title: Scholarly Persecution in Early Muslim Polities
Folder: 03 Projects/Scholarly Persecution in Early Muslim Polities
Slug: scholarly-persecution-in-early-muslim-polities
```

## Obsidian Workspace

When Obsidian writing is enabled, a project creates:

```txt
03 Projects/
  Project Name/
    Project.md
    Instructions.md
    Sources.md
    Working Memory.md
```

Zayn does not create empty future folders like Notes, Syntheses, Lectures, Claim Maps, or Drill Sets. Those should appear only when the user actually creates that kind of output.

If the user adds sources, Zayn lazily creates:

```txt
03 Projects/
  Project Name/
    Sources/
      Source Title/
        Source Title.md
        PDF/
          Source Title.pdf
```

## Source Ownership

Canonical reader source packs still exist in:

```txt
01 Sources/{Source Title}/
```

A project also creates project-local source hubs in:

```txt
03 Projects/{Project}/Sources/{Source Title}/{Source Title}.md
```

This gives the project a navigable source area while keeping the normal Zayn document library and parser storage intact.

Project-local source notes include the source title, source type, project ID/title, linked Zayn document ID, original filename, page count when known, source role, and managed sections for notes and knowledge links.

## Project Creation Flow

The v1 wizard supports:

1. naming a project
2. uploading starting PDFs
3. optionally adding pasted text sources
4. showing light source intake summaries
5. asking what the project is for
6. generating project instructions from that explanation, or saving exact custom instructions
7. previewing instructions before saving

Instruction generation uses the configured assistant LLM when available. If no provider is configured, Zayn generates a deterministic local draft so project creation still works.

## Source Intake

Zayn stores a light intake summary for each linked source:

- title
- original filename
- source type
- file type
- page count when available
- detected author when safely available
- parser
- segment count
- short rough description from existing parsed text when available
- rough topic
- obvious key terms from the title
- linked document ID
- source note path

This intake is intentionally lightweight. It should not require full OCR, full document parsing, or a DeepSeek call.

## Current Limits

Projects v1 does not yet:

- inject project instructions into document chat
- create project-scoped conversations
- perform cross-source synthesis
- create project memory automatically
- create project notes automatically
- migrate or clean existing Obsidian vault files

Those are future missions.

## Project Chat Placeholder

Future project chat should support three scopes:

- document-scoped conversation
- project-scoped conversation
- project plus active-source conversation

Projects v1 intentionally does not alter the existing conversation storage or prompt routing. The next project-chat mission should add `project_id` to the conversation context carefully, without breaking existing document conversations.

## Future Work

Likely next steps:

- project-scoped chat
- project memory and open questions
- project note/synthesis tools
- project-aware Knowledge Weaving
- cross-source retrieval and comparison
- project dashboard or project home view
- optional project archive/export
