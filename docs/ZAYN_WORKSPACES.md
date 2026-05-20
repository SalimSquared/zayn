# Zayn Workspaces

Mission One makes each document its own Zayn workspace.

## Local Conversations

Each document now has separate conversations instead of one global chat stream.
Conversation files live under the canonical App Support data directory:

```text
~/Library/Application Support/com.zayn/data/conversations/
  {document_id}/
    conversations.json
    {conversation_id}.json
```

`conversations.json` stores the lightweight list for the UI. Each
`{conversation_id}.json` stores the full message history for that conversation.

The first user message gives a new chat its local title. Zayn does not call an
LLM for title generation.

## Obsidian Mirroring

When Obsidian writing is enabled in local settings, Zayn mirrors document
workspaces into the configured vault path:

```text
{Obsidian Vault}/Documents/{safe_document_title}/
  Document.md
  Metadata.md
  Highlights.md
  Conversations/
    {conversation_id} - {safe_conversation_title}.md
  Artifacts/
    Notes/
    Summaries/
    Drill Sets/
    Lectures/
    Claim Maps/
    Other/
  Miss List.md
  Tasks.md
```

Conversation markdown is readable, not JSON. It uses frontmatter with the
document and conversation IDs, then plain Markdown sections for each user/Zayn
message.

Stable filenames begin with `conversation_id`, so renaming a chat does not
break the underlying identity. If the title changes, Zayn removes stale title
variants for that same conversation ID and writes the new file.

If Obsidian writing is disabled, Zayn keeps local conversation storage and
skips vault writes.

## Artifacts

Artifacts are durable Markdown outputs created from Zayn conversations or
document context. They live locally under:

```text
~/Library/Application Support/com.zayn/data/artifacts/{document_id}/
```

When Obsidian writing is enabled, artifact files are mirrored under the
document workspace `Artifacts/` folder with stable artifact-id filenames. Notes
are artifact type `note`, so document notes and generated study outputs share
the same workspace model.

## Memory

Each conversation can keep a compact thread summary so long chats remain useful
without sending the full transcript into every future LLM call.

Document-level memory lives under:

```text
~/Library/Application Support/com.zayn/data/workspace_memory/{document_id}.json
```

When Obsidian writing is enabled, Zayn mirrors this as:

```text
{Obsidian Vault}/Documents/{document}/Workspace Memory.md
```

Conversation Markdown also includes a `Thread Summary` section when available.

## Miss Lists

Each document can also keep a Miss List: weak points plus a small drill queue.
Local files live under:

```text
~/Library/Application Support/com.zayn/data/learning_traces/{document_id}.json
```

When Obsidian writing is enabled, Zayn mirrors these traces to:

```text
{Obsidian Vault}/Documents/{document}/Miss List.md
```

The Miss List stores titles, descriptions, mastery/status, source IDs, and
queued drills. It does not copy private learning-profile Markdown or full
conversation transcripts.

## Tasks And Follow-ups

Zayn can now turn conversation into local tasks and follow-ups after user
confirmation. Local tasks live under:

```text
~/Library/Application Support/com.zayn/data/tasks/tasks.json
```

When Obsidian writing is enabled, Zayn mirrors global tasks to
`{Obsidian Vault}/Zayn System/Tasks.md` and document-linked tasks to the
document workspace `Tasks.md`.

## Morning Briefings And Vault Search

Zayn can build a local Morning Briefing from open tasks, recent documents,
recent conversations, artifacts, weak points, queued drills, and workspace
memory. Saved briefings are mirrored to:

```text
{Obsidian Vault}/Zayn System/Briefings/YYYY-MM-DD Morning Briefing.md
```

Zayn also has a keyword-search foundation for the configured Obsidian vault. It
searches Markdown files under the vault path, skips `.obsidian`, and returns
titles, snippets, and paths. It does not index the full filesystem or use
embeddings yet.

## Assistant Core

Zayn can now load a global personal context file, `working_with_salim.md`, from
the configured vault or App Support. This is separate from document learning
profiles: it guides how Zayn works with Salim generally, while learning profiles
guide study style for a document/workspace.

The assistant router decides when to include tasks, briefing context, weak
points, Obsidian search results, document context, and action proposals. This
keeps document work focused without turning every prompt into a dump of every
available store.

## Why This Matters

Zayn should feel less like one chat box and more like a document-aware study
workspace:

- open a document
- read or listen
- start separate chats for separate lines of thought
- preserve each document's questions, explanations, and study outputs
- mirror useful work into Obsidian

## Future Missions

- fold the learning profile into document workspace notes
- add a Reading Setup modal for parser/cleanup/voice choices
- add richer artifact editing and backlinks
- connect notes/highlights/artifacts more tightly to Obsidian links
- add richer drill sessions and spaced repetition from miss lists
- improve briefing synthesis and Obsidian search ranking
- add richer assistant tool routing and personal integrations
