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

When Obsidian writing is enabled in local settings, Zayn creates a clean source
home in the configured vault path:

```text
{Obsidian Vault}/Documents/{safe_document_title}/
  Source.md
```

Zayn does not create empty folders just in case. Notes, glossaries, artifacts,
and other learning outputs appear only when the user deliberately creates them.
Raw conversations, workspace memory, activity, tasks, and learning traces stay
in App Support by default.

Advanced mirror toggles can still export raw conversations or internal traces
for users who explicitly want them, but these are off by default.

If Obsidian writing is disabled, Zayn keeps local conversation storage and
skips vault writes.

## Artifacts

Artifacts are durable Markdown outputs created from Zayn conversations or
document context. They live locally under:

```text
~/Library/Application Support/com.zayn/data/artifacts/{document_id}/
```

When Obsidian writing is enabled, artifact files are mirrored under the
document workspace `Artifacts/` folder with human-readable filenames. Artifact
folders are created only when that artifact type actually exists.

## Memory

Each conversation can keep a compact thread summary so long chats remain useful
without sending the full transcript into every future LLM call.

Document-level memory lives under:

```text
~/Library/Application Support/com.zayn/data/workspace_memory/{document_id}.json
```

If the advanced workspace-memory mirror is enabled, Zayn mirrors this as:

```text
{Obsidian Vault}/Documents/{document}/Workspace Memory.md
```

Conversation Markdown includes a `Thread Summary` section only when the raw
conversation mirror is enabled.

## Miss Lists

Each document can also keep a Miss List: weak points plus a small drill queue.
Local files live under:

```text
~/Library/Application Support/com.zayn/data/learning_traces/{document_id}.json
```

If the advanced miss-list mirror is enabled, Zayn mirrors these traces to:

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

If the advanced task mirror is enabled, Zayn mirrors document-linked tasks to
the document workspace `Tasks.md`.

## Morning Briefings And Vault Search

Zayn can build a local Morning Briefing from open tasks, recent documents,
recent conversations, artifacts, weak points, queued drills, and workspace
memory. Saved briefings are mirrored to:

```text
{Obsidian Vault}/Assistant/Briefings/YYYY-MM-DD Morning Briefing.md
```

Zayn also has a keyword-search foundation for the configured Obsidian vault. It
searches Markdown files under the vault path, skips `.obsidian`, and returns
titles, snippets, and paths. It does not index the full filesystem or use
embeddings yet.

## Assistant Core

Zayn can now load a global personal context file, `working_with_salim.md`, from
App Support or legacy vault fallback paths. This is separate from document learning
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
