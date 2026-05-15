# engine/

Local Python engine for KalamReader.

Subfolders:

- `api/` — FastAPI app and routes
- `document_parser/` — PDF/text parsing adapters such as PyMuPDF and later Docling
- `tts/` — Chatterbox/local TTS integration and audio cache logic
- `db/` — SQLite models and persistence
- `storage/` — local filesystem storage helpers
