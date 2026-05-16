# engine/assistant/

Document-aware study assistant ("Ask Zayn") for the KalamReader/Zayn platform.

This module provides a lightweight LLM abstraction to let users ask questions, summarize, and generate study material based on the document they are currently reading.

## Configuration

To enable the assistant, set the following environment variables:

- `ZAYN_LLM_PROVIDER` (e.g., `openai-compatible`)
- `ZAYN_LLM_API_KEY` (Your API key for the chosen provider)
- `ZAYN_LLM_BASE_URL` (Optional, defaults to `https://api.openai.com/v1`)
- `ZAYN_LLM_MODEL` (Optional, defaults to `gpt-3.5-turbo`)

If no API key is provided, the assistant degrades gracefully and reports itself as unconfigured.

## Features

- **Ask**: Answer specific questions based on the document context.
- **Explain**: Explain a selected passage simply.
- **Summarize**: Summarize a section or the document.
- **Study Questions**: Generate review questions.
- **Study Artifacts**: Generate persistent study guides, flashcards, key terms, or checklists based on various source modes (selected context, search queries, or document headings) that are exported with Obsidian-ready Markdown frontmatter.

## Architecture

This is "Study Assistant v1". It uses simple proximity-based context building (grabbing nearby segments) for selections, and **SQLite FTS5** lexical full-text search to retrieve segments across the document when the user asks a specific question. This ensures fast, deterministic, and accurate responses for specific passages without needing an external vector database or complex embeddings yet. Future phases may introduce semantic embeddings and cross-document global research.
