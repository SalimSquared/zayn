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
  Notes/
  Artifacts/
```

Conversation markdown is readable, not JSON. It uses frontmatter with the
document and conversation IDs, then plain Markdown sections for each user/Zayn
message.

Stable filenames begin with `conversation_id`, so renaming a chat does not
break the underlying identity. If the title changes, Zayn removes stale title
variants for that same conversation ID and writes the new file.

If Obsidian writing is disabled, Zayn keeps local conversation storage and
skips vault writes.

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
- make artifacts first-class conversation outputs
- add conversation summaries and memory so very long chats stay useful
- connect notes/highlights/artifacts more tightly to Obsidian links
