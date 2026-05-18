# Zayn Artifacts

Artifacts are durable outputs created from work with a document and Zayn conversation.
They also feed document workspace memory, so Zayn can remember which outputs
were created without rereading every conversation turn.

Examples:

- notes
- summaries
- drill sets
- flashcards
- driving lectures
- claim maps
- concept maps
- study guides

Artifacts are not a separate study dashboard. They are saved results from a document conversation or from a deliberate document-tool action.

## Local Storage

Artifacts are stored under the App Support data directory:

```text
~/Library/Application Support/com.zayn/data/artifacts/
  {document_id}/
    artifacts.json
    {artifact_id}.json
    {artifact_id}.md
```

Each artifact records:

- `document_id`
- `conversation_id`
- artifact type
- title
- Markdown content
- source message ids
- timestamps
- metadata such as the selected learning profile

## Creating Artifacts

From a Zayn answer, the user can save the response as a note or artifact. The saved artifact stays linked to the current document, conversation, and source assistant message.

The Artifacts document tool can still generate a structured artifact from current document context, but the product model is that artifacts are outputs from the document workspace.

## Notes

Notes are artifact type `note`. The Notes tool now saves manual notes into the artifact store while still keeping highlights available around selected document segments.

## Miss Lists

Miss Lists are related to artifacts but stored separately as learning traces.
They track editable weak points and drill items under:

```text
~/Library/Application Support/com.zayn/data/learning_traces/{document_id}.json
```

See `docs/ZAYN_MISS_LISTS.md` for the retention workflow.

## Obsidian Mirroring

When Obsidian writing is enabled, artifacts are mirrored into the document workspace:

```text
{Obsidian Vault}/Documents/{document}/Artifacts/
  Notes/
  Summaries/
  Drill Sets/
  Lectures/
  Claim Maps/
  Other/
```

Artifact files use stable id-prefixed filenames:

```text
{artifact_id} - {safe_title}.md
```

Artifact Markdown includes frontmatter:

```yaml
---
type: zayn-artifact
artifact_type: note
document_id: ...
conversation_id: ...
artifact_id: ...
title: ...
learning_profile: deep_learning
source_message_ids:
  - ...
---
```

Learning profile content is never copied into artifact files. Only the profile id is recorded.

## Future Work

- richer artifact editing
- artifact cards that can be inserted back into conversations
- spaced repetition from miss lists
- links across documents
- artifact search
- Obsidian backlinks and tags
- flashcard export
