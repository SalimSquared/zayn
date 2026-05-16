# engine/db/

SQLite persistence layer for the Zayn workspace.

Zayn is a persistent study workspace. When you import a document, its metadata, reading progress, assistant chat history, study notes, and highlights are stored locally in SQLite.

- `connection.py` configures the SQLite connection.
- `schema.py` defines the tables (documents, reading_progress, assistant_messages, notes, highlights, study_artifacts) and the FTS5 virtual table (`segments_fts`).
- `repository.py` provides the data access layer and handles FTS indexing during import/filtering.

## Note on Files

- The actual parsed segment contents and the original uploaded PDF still live as JSON and PDF files in `data/documents/`. SQLite only stores paths and metadata, not the heavy document data itself.
- Audio segment files are cached in `data/audio_cache/`.

This ensures the SQLite database remains lightweight and fast.