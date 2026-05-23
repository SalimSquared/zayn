"""Database schema definitions and initialization."""

from .connection import get_connection

SCHEMA_V1 = """
CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    original_filename TEXT,
    stored_pdf_path TEXT,
    extracted_json_path TEXT,
    parser TEXT,
    page_count INTEGER,
    block_count INTEGER,
    segment_count INTEGER,
    created_at TEXT,
    updated_at TEXT
);

CREATE TABLE IF NOT EXISTS document_settings (
    document_id TEXT PRIMARY KEY,
    filter_settings_json TEXT,
    parser_settings_json TEXT,
    FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reading_progress (
    document_id TEXT PRIMARY KEY,
    active_segment_id TEXT,
    current_segment_index INTEGER,
    playback_rate REAL,
    updated_at TEXT,
    FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS assistant_messages (
    id TEXT PRIMARY KEY,
    document_id TEXT,
    role TEXT,
    mode TEXT,
    content TEXT,
    active_segment_id TEXT,
    context_segment_ids_json TEXT,
    provider TEXT,
    model TEXT,
    created_at TEXT,
    FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notes (
    id TEXT PRIMARY KEY,
    document_id TEXT,
    segment_id TEXT,
    content TEXT,
    created_at TEXT,
    updated_at TEXT,
    FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS highlights (
    id TEXT PRIMARY KEY,
    document_id TEXT,
    segment_id TEXT,
    color TEXT,
    note TEXT,
    created_at TEXT,
    FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS study_artifacts (
    id TEXT PRIMARY KEY,
    document_id TEXT NOT NULL,
    artifact_type TEXT NOT NULL,
    title TEXT,
    content TEXT NOT NULL,
    source_mode TEXT,
    active_segment_id TEXT,
    query TEXT,
    context_segment_ids_json TEXT,
    provider TEXT,
    model TEXT,
    exported_markdown_path TEXT,
    created_at TEXT,
    updated_at TEXT,
    FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
);

CREATE VIRTUAL TABLE IF NOT EXISTS segments_fts USING fts5(
    document_id UNINDEXED,
    segment_id UNINDEXED,
    page_number UNINDEXED,
    block_id UNINDEXED,
    segment_index UNINDEXED,
    text
);

CREATE TABLE IF NOT EXISTS bookmark_folders (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT DEFAULT '#b89155',
    sort_order INTEGER DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bookmarks (
    id TEXT PRIMARY KEY,
    document_id TEXT NOT NULL,
    segment_id TEXT NOT NULL,
    block_id TEXT,
    page_number INTEGER,
    text TEXT NOT NULL,
    note TEXT,
    folder_id TEXT,
    color TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE,
    FOREIGN KEY(folder_id) REFERENCES bookmark_folders(id) ON DELETE SET NULL
);
"""

def init_db():
    """Ensure database and tables exist."""
    with get_connection() as conn:
        conn.executescript(SCHEMA_V1)
