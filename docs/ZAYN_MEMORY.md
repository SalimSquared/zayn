# Zayn Memory

Zayn uses memory so a document workspace does not become one giant chat transcript.

There are two memory layers:

- conversation memory
- document workspace memory

Both stay local unless the user has enabled Obsidian mirroring.

## Conversation Memory

Each document conversation can store:

- `summary`
- `summary_updated_at`
- `memory_items`
- `last_summarized_message_id`
- `last_summarized_at`

The summary is compact Markdown meant to preserve continuity:

- thread focus
- user questions
- key explanations
- clarified concepts
- unresolved questions
- artifacts or notes created
- weak points noticed
- next useful step

Zayn includes the thread summary plus the most recent messages in future prompts. This avoids sending the entire old chat every time while keeping the thread coherent.

Conversation files live under:

```text
~/Library/Application Support/com.zayn/data/conversations/{document_id}/
```

## Document Workspace Memory

Document-level memory is stored under:

```text
~/Library/Application Support/com.zayn/data/workspace_memory/{document_id}.json
```

It collects a compact view of:

- conversation summaries
- important artifacts
- open weak points
- drill queue counts
- open document-linked tasks and follow-ups
- workspace-level insights
- next study directions

The first version builds a simple workspace index from conversation summaries,
artifacts, miss lists, and task metadata. It is intentionally conservative.

## Obsidian Mirroring

If direct Obsidian writing is enabled, Zayn writes:

```text
{Obsidian Vault}/Documents/{Document}/Workspace Memory.md
```

Conversation Markdown also includes a `Thread Summary` section near the top when a summary exists.

Zayn does not copy private learning-profile Markdown into memory files. It may record the selected learning profile id, but not the full profile content.

## Briefing Use

Morning Briefing reads memory summaries as one local signal among tasks, recent
documents, artifacts, and miss lists. Memory summaries help Zayn identify open
loops without sending entire conversation transcripts into the briefing.

The briefing does not store or mirror private learning-profile Markdown. It may
refer to document work, task titles, weak point titles, and workspace summaries.

## What Is Not Stored

Zayn memory should not store:

- API keys
- Azure keys
- LLM keys
- full private learning profile content
- generated audio
- uploaded PDFs

## Future Work

- user-editable memory beyond miss lists
- better memory search
- cross-document memory
- automatic weak point suggestions from repeated confusion
- spaced repetition from memory items
- richer artifact-memory links
