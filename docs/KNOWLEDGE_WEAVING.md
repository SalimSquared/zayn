# Zayn Knowledge Weaving

Knowledge Weaving turns useful reading conversations into durable Obsidian notes. It is different from saving a chat transcript: Zayn removes chat residue, preserves source-grounded knowledge, links back to the document workspace, and uses existing vault notes as candidate connections.

## Layers

Zayn treats Obsidian as two related layers:

- `Documents/{Document}/`: source-specific work such as `Source.md`, `Reading Map.md`, conversations, notes, glossaries, artifacts, tasks, and miss lists.
- `Knowledge/`: durable cross-document notes such as concepts, claims, questions, terms, frameworks, and bridges.
- `03 Projects/{Project}/`: project-specific workspaces that collect sources,
  project instructions, source indexes, and future project memory.

Document-local notes can be created more freely. Global knowledge notes should be previewed and approved because they shape the wider graph.

## Workflow

The main action is **Distill to Obsidian**.

1. Open a Zayn assistant message menu.
2. Choose `Distill to Obsidian`.
3. Add your own note, correction, or instruction.
4. Choose note type and destination, or leave both on `Auto`.
5. Generate a preview.
6. Create the note, create it and update source/map files, or add it to the Weaving Queue.

Selected reader passages can also be woven through the selected-passage chip.

## DeepSeek Role

DeepSeek is used as a structured synthesis worker. Zayn sends it:

- source document metadata,
- selected passage context when available,
- the user note or question,
- the relevant Zayn message/conversation context,
- candidate Obsidian notes that actually exist,
- source note and reading map excerpts when present.

DeepSeek must return JSON. Zayn validates the JSON before showing a preview or writing files.

## Note Types

V1 supports:

- `source_note`
- `reading_map`
- `source_glossary`
- `concept_note`
- `claim_note`
- `question_note`
- `bridge_note`
- `term_note`
- `conversation_distillation`
- `highlight_note`

## Link Discipline

Zayn separates links into two categories:

- Existing links: notes found in the vault candidate list.
- Suggested links: useful future notes that may not exist yet.

The model is instructed not to hallucinate existing vault notes. Suggested notes are previewed, not automatically created.

## Safety

Knowledge Weaving:

- never writes outside the configured Obsidian vault,
- never overwrites existing files by default,
- validates relative paths,
- strips common assistant signoffs,
- avoids raw prompt exposure,
- never stores or shows API keys,
- does not include private learning profile contents in generated notes.

Source and Reading Map updates use managed sections so user writing is preserved.

## Weaving Queue

If a preview is useful but not ready, choose `Add to Weaving Queue`. Zayn stores
the plan locally under App Support. The queue is not mirrored into Obsidian by
default because the vault should stay focused on notes, not app state.

## Glossary Example

For a chat answer explaining Arabic and Islamic legal-political terms such as `qaḍāʾ`, `bayʿa`, `fatwā`, `Miḥna`, and `zandaqa`, Zayn should create a source glossary rather than a transcript. The note should preserve the term explanations, link to the source, include a synthesis section about why the terms matter together, and remove lines like “Anything else you want unpacked?”

## Future Work

- richer diff previews,
- user-approved global note creation flows,
- project-aware weaving from a project's instructions and linked sources,
- embedding-based vault retrieval,
- source quote/page verification,
- graph view of proposed links,
- batch weaving from highlights.
