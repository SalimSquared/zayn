# Zayn Obsidian Search

Obsidian search is the first foundation for letting Zayn reconnect local notes
to the current document or conversation.

## Scope

This is simple keyword search over the configured Obsidian vault. It does not
use embeddings, vector databases, cloud indexing, or filesystem-wide search.

Zayn only searches:

```text
exports.obsidian_vault_path
```

from local settings.

## Behavior

The backend searches Markdown files (`*.md`) under the configured vault and
excludes `.obsidian`.

Results include:

- absolute path
- relative path
- title from the first Markdown heading, or filename
- snippet
- simple score
- modified timestamp

Scoring is intentionally lightweight:

- path/title matches score higher
- heading matches score higher
- body term frequency contributes up to a cap
- recent modified time breaks ties

Large Markdown files are skipped to avoid sluggish search.

## API

```text
GET /obsidian/search?q=...
```

If no vault is configured, or the vault path is missing, the API returns a clear
error instead of searching the wider filesystem.

## UI

The `Command` surface in the library rail includes a vault search box. It shows
matching note titles, relative paths, and snippets.

Zayn chat also has a light heuristic integration: when the user asks phrases
such as “search my notes” or “check my Obsidian,” local vault search results can
be included as context for the assistant response.

## Privacy

Search is local. Zayn does not modify vault files during search. Search results
may be sent to the configured LLM only when the user asks Zayn a note-search
question in chat and the assistant request needs that context.

## Future Work

- better ranking
- note-opening links from the UI
- document-aware search queries
- embeddings/vector search
- citations into local note paths
- command palette integration
