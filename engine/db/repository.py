"""Database repository for Zayn workspace."""

import json
import uuid
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from .connection import get_connection

def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

# --- Documents ---

def get_document(document_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
        if not row:
            return None
        doc = dict(row)
        # Rename id -> document_id for compatibility with old manifest format
        doc["document_id"] = doc.pop("id")
        
        # Load settings
        settings_row = conn.execute("SELECT filter_settings_json FROM document_settings WHERE document_id = ?", (document_id,)).fetchone()
        if settings_row and settings_row["filter_settings_json"]:
            doc["filter_settings"] = json.loads(settings_row["filter_settings_json"])
            
        return doc

def list_documents() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM documents ORDER BY created_at DESC").fetchall()
        docs = []
        for row in rows:
            doc = dict(row)
            doc["document_id"] = doc.pop("id")
            docs.append(doc)
        return docs

def upsert_document(doc: Dict[str, Any]) -> None:
    doc_id = doc.get("document_id") or doc.get("id")
    now = doc.get("created_at") or _now_iso()
    updated = doc.get("updated_at") or _now_iso()
    
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO documents (
                id, original_filename, stored_pdf_path, extracted_json_path, 
                parser, page_count, block_count, segment_count, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                original_filename=excluded.original_filename,
                stored_pdf_path=excluded.stored_pdf_path,
                extracted_json_path=excluded.extracted_json_path,
                parser=excluded.parser,
                page_count=excluded.page_count,
                block_count=excluded.block_count,
                segment_count=excluded.segment_count,
                updated_at=?
        """, (
            doc_id,
            doc.get("original_filename"),
            doc.get("stored_pdf_path"),
            doc.get("extracted_json_path"),
            doc.get("parser"),
            doc.get("page_count"),
            doc.get("block_count"),
            doc.get("segment_count"),
            now,
            updated,
            updated
        ))
        
        if "filter_settings" in doc:
            conn.execute("""
                INSERT INTO document_settings (document_id, filter_settings_json)
                VALUES (?, ?)
                ON CONFLICT(document_id) DO UPDATE SET filter_settings_json=excluded.filter_settings_json
            """, (doc_id, json.dumps(doc["filter_settings"])))


def delete_document(document_id: str) -> bool:
    """Delete a document and database-owned rows linked to it."""
    with get_connection() as conn:
        existing = conn.execute("SELECT id FROM documents WHERE id = ?", (document_id,)).fetchone()
        if not existing:
            return False
        for table in (
            "document_settings",
            "reading_progress",
            "assistant_messages",
            "notes",
            "highlights",
            "study_artifacts",
            "segments_fts",
        ):
            conn.execute(f"DELETE FROM {table} WHERE document_id = ?", (document_id,))
        conn.execute("DELETE FROM documents WHERE id = ?", (document_id,))
        return True

# --- Reading Progress ---

def get_reading_progress(document_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM reading_progress WHERE document_id = ?", (document_id,)).fetchone()
        return dict(row) if row else None

def save_reading_progress(document_id: str, active_segment_id: Optional[str], current_segment_index: int, playback_rate: float) -> Dict[str, Any]:
    now = _now_iso()
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO reading_progress (document_id, active_segment_id, current_segment_index, playback_rate, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(document_id) DO UPDATE SET
                active_segment_id=excluded.active_segment_id,
                current_segment_index=excluded.current_segment_index,
                playback_rate=excluded.playback_rate,
                updated_at=excluded.updated_at
        """, (document_id, active_segment_id, current_segment_index, playback_rate, now))
    return get_reading_progress(document_id)

# --- Assistant Messages ---

def get_assistant_messages(document_id: str) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM assistant_messages WHERE document_id = ? ORDER BY created_at ASC", (document_id,)).fetchall()
        msgs = []
        for row in rows:
            msg = dict(row)
            if msg.get("context_segment_ids_json"):
                msg["context_segment_ids"] = json.loads(msg["context_segment_ids_json"])
            msgs.append(msg)
        return msgs

def save_assistant_message(
    document_id: str, role: str, content: str, mode: str = "ask",
    active_segment_id: str = None, context_segment_ids: List[str] = None,
    provider: str = None, model: str = None
) -> Dict[str, Any]:
    msg_id = f"msg_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
    now = _now_iso()
    ctx_json = json.dumps(context_segment_ids) if context_segment_ids else None
    
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO assistant_messages (
                id, document_id, role, mode, content, active_segment_id, 
                context_segment_ids_json, provider, model, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            msg_id, document_id, role, mode, content, active_segment_id,
            ctx_json, provider, model, now
        ))
        
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM assistant_messages WHERE id = ?", (msg_id,)).fetchone()
        msg = dict(row)
        if msg.get("context_segment_ids_json"):
            msg["context_segment_ids"] = json.loads(msg["context_segment_ids_json"])
        return msg

# --- Notes ---

def get_notes(document_id: str) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM notes WHERE document_id = ? ORDER BY created_at DESC", (document_id,)).fetchall()
        return [dict(row) for row in rows]

def create_note(document_id: str, content: str, segment_id: str = None) -> Dict[str, Any]:
    note_id = f"note_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
    now = _now_iso()
    
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO notes (id, document_id, segment_id, content, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (note_id, document_id, segment_id, content, now, now))
        row = conn.execute("SELECT * FROM notes WHERE id = ?", (note_id,)).fetchone()
        return dict(row)

def update_note(note_id: str, content: str) -> Optional[Dict[str, Any]]:
    now = _now_iso()
    with get_connection() as conn:
        conn.execute("UPDATE notes SET content = ?, updated_at = ? WHERE id = ?", (content, now, note_id))
        row = conn.execute("SELECT * FROM notes WHERE id = ?", (note_id,)).fetchone()
        return dict(row) if row else None

def delete_note(note_id: str) -> bool:
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM notes WHERE id = ?", (note_id,))
        return cursor.rowcount > 0

# --- Highlights ---

def get_highlights(document_id: str) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM highlights WHERE document_id = ? ORDER BY created_at DESC", (document_id,)).fetchall()
        return [dict(row) for row in rows]

def create_highlight(document_id: str, segment_id: str, color: str, note: str = None) -> Dict[str, Any]:
    hl_id = f"hl_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
    now = _now_iso()
    
    with get_connection() as conn:
        # Enforce one highlight per segment for now (replace existing)
        existing = conn.execute("SELECT id FROM highlights WHERE document_id = ? AND segment_id = ?", (document_id, segment_id)).fetchone()
        if existing:
            conn.execute("DELETE FROM highlights WHERE id = ?", (existing["id"],))
            
        conn.execute("""
            INSERT INTO highlights (id, document_id, segment_id, color, note, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (hl_id, document_id, segment_id, color, note, now))
        row = conn.execute("SELECT * FROM highlights WHERE id = ?", (hl_id,)).fetchone()
        return dict(row)

def delete_highlight(highlight_id: str) -> bool:
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM highlights WHERE id = ?", (highlight_id,))
        return cursor.rowcount > 0

# --- Bookmark Folders ---

def get_bookmark_folders() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("""
            SELECT f.*,
                   COUNT(b.id) AS bookmark_count
            FROM bookmark_folders f
            LEFT JOIN bookmarks b ON b.folder_id = f.id
            GROUP BY f.id
            ORDER BY f.sort_order ASC, f.created_at ASC
        """).fetchall()
        return [dict(row) for row in rows]


def create_bookmark_folder(name: str, color: str = "#b89155") -> Dict[str, Any]:
    folder_id = f"bkf_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
    now = _now_iso()
    with get_connection() as conn:
        max_order = conn.execute("SELECT COALESCE(MAX(sort_order), -1) FROM bookmark_folders").fetchone()[0]
        conn.execute(
            "INSERT INTO bookmark_folders (id, name, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?)",
            (folder_id, name, color, max_order + 1, now),
        )
        row = conn.execute("SELECT * FROM bookmark_folders WHERE id = ?", (folder_id,)).fetchone()
        return {**dict(row), "bookmark_count": 0}


def update_bookmark_folder(folder_id: str, name: str = None, color: str = None) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        folder = conn.execute("SELECT * FROM bookmark_folders WHERE id = ?", (folder_id,)).fetchone()
        if not folder:
            return None
        new_name = name if name is not None else folder["name"]
        new_color = color if color is not None else folder["color"]
        conn.execute(
            "UPDATE bookmark_folders SET name = ?, color = ? WHERE id = ?",
            (new_name, new_color, folder_id),
        )
        row = conn.execute("SELECT f.*, COUNT(b.id) AS bookmark_count FROM bookmark_folders f LEFT JOIN bookmarks b ON b.folder_id = f.id WHERE f.id = ? GROUP BY f.id", (folder_id,)).fetchone()
        return dict(row) if row else None


def delete_bookmark_folder(folder_id: str) -> bool:
    with get_connection() as conn:
        conn.execute("UPDATE bookmarks SET folder_id = NULL WHERE folder_id = ?", (folder_id,))
        cursor = conn.execute("DELETE FROM bookmark_folders WHERE id = ?", (folder_id,))
        return cursor.rowcount > 0


# --- Bookmarks ---

def _bookmark_row_to_dict(row: sqlite3.Row) -> Dict[str, Any]:
    return dict(row)


def get_bookmarks(document_id: str = None, folder_id: str = None) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        query = """
            SELECT b.*,
                   d.original_filename AS document_name,
                   bf.name AS folder_name,
                   bf.color AS folder_color
            FROM bookmarks b
            LEFT JOIN documents d ON d.id = b.document_id
            LEFT JOIN bookmark_folders bf ON bf.id = b.folder_id
        """
        conditions = []
        params: list = []
        if document_id is not None:
            conditions.append("b.document_id = ?")
            params.append(document_id)
        if folder_id is not None:
            if folder_id == "__unfiled__":
                conditions.append("b.folder_id IS NULL")
            else:
                conditions.append("b.folder_id = ?")
                params.append(folder_id)
        if conditions:
            query += " WHERE " + " AND ".join(conditions)
        query += " ORDER BY b.created_at DESC"
        rows = conn.execute(query, params).fetchall()
        return [dict(row) for row in rows]


def get_bookmark(bookmark_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute("""
            SELECT b.*, d.original_filename AS document_name,
                   bf.name AS folder_name, bf.color AS folder_color
            FROM bookmarks b
            LEFT JOIN documents d ON d.id = b.document_id
            LEFT JOIN bookmark_folders bf ON bf.id = b.folder_id
            WHERE b.id = ?
        """, (bookmark_id,)).fetchone()
        return dict(row) if row else None


def create_bookmark(
    document_id: str,
    segment_id: str,
    text: str,
    block_id: str = None,
    page_number: int = None,
    note: str = None,
    folder_id: str = None,
    color: str = None,
) -> Dict[str, Any]:
    bk_id = f"bk_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
    now = _now_iso()
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO bookmarks (id, document_id, segment_id, block_id, page_number, text, note, folder_id, color, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (bk_id, document_id, segment_id, block_id, page_number, text, note, folder_id, color, now))
        row = conn.execute("""
            SELECT b.*, d.original_filename AS document_name,
                   bf.name AS folder_name, bf.color AS folder_color
            FROM bookmarks b
            LEFT JOIN documents d ON d.id = b.document_id
            LEFT JOIN bookmark_folders bf ON bf.id = b.folder_id
            WHERE b.id = ?
        """, (bk_id,)).fetchone()
        return dict(row)


def update_bookmark(bookmark_id: str, note: str = None, folder_id: str = ..., color: str = None) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        existing = conn.execute("SELECT * FROM bookmarks WHERE id = ?", (bookmark_id,)).fetchone()
        if not existing:
            return None
        new_note = note if note is not None else existing["note"]
        # folder_id uses sentinel so None can explicitly clear the folder
        new_folder_id = existing["folder_id"] if folder_id is ... else folder_id
        new_color = color if color is not None else existing["color"]
        conn.execute(
            "UPDATE bookmarks SET note = ?, folder_id = ?, color = ? WHERE id = ?",
            (new_note, new_folder_id, new_color, bookmark_id),
        )
        return get_bookmark(bookmark_id)


def delete_bookmark(bookmark_id: str) -> bool:
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM bookmarks WHERE id = ?", (bookmark_id,))
        return cursor.rowcount > 0


def get_document_bookmark_for_segment(document_id: str, segment_id: str) -> Optional[Dict[str, Any]]:
    """Return a bookmark for this segment if one exists, else None."""
    with get_connection() as conn:
        row = conn.execute("""
            SELECT b.*, d.original_filename AS document_name,
                   bf.name AS folder_name, bf.color AS folder_color
            FROM bookmarks b
            LEFT JOIN documents d ON d.id = b.document_id
            LEFT JOIN bookmark_folders bf ON bf.id = b.folder_id
            WHERE b.document_id = ? AND b.segment_id = ?
            LIMIT 1
        """, (document_id, segment_id)).fetchone()
        return dict(row) if row else None


# --- Search ---

def rebuild_segment_index(document_id: str, segments: List[Dict[str, Any]]) -> None:
    with get_connection() as conn:
        try:
            conn.execute("DELETE FROM segments_fts WHERE document_id = ?", (document_id,))
            for seg in segments:
                if seg.get("is_skipped"):
                    continue
                text = seg.get("clean_tts_text") or seg.get("display_text") or seg.get("original_text", "")
                if not text.strip():
                    continue
                conn.execute("""
                    INSERT INTO segments_fts (document_id, segment_id, page_number, block_id, segment_index, text)
                    VALUES (?, ?, ?, ?, ?, ?)
                """, (
                    document_id,
                    seg.get("id"),
                    seg.get("page_number"),
                    seg.get("block_id"),
                    seg.get("segment_index"),
                    text
                ))
        except sqlite3.OperationalError as e:
            import logging
            logging.getLogger("zayn.db").warning(f"FTS5 rebuild failed (is FTS5 enabled?): {e}")

def search_document_segments(document_id: str, query: str, limit: int = 10) -> List[Dict[str, Any]]:
    if not query.strip():
        return []
    with get_connection() as conn:
        # FTS5 search
        clean_query = query.replace('"', '""')
        match_expr = f'"{clean_query}"'
        
        try:
            rows = conn.execute("""
                SELECT document_id, segment_id, page_number, block_id, segment_index, text, rank as score
                FROM segments_fts 
                WHERE document_id = ? AND segments_fts MATCH ? 
                ORDER BY rank 
                LIMIT ?
            """, (document_id, match_expr, limit)).fetchall()
            return [dict(row) for row in rows]
        except sqlite3.OperationalError:
            # Fallback to LIKE if FTS5 syntax fails or table is missing
            rows = conn.execute("""
                SELECT document_id, segment_id, page_number, block_id, segment_index, text, 1.0 as score
                FROM segments_fts
                WHERE document_id = ? AND text LIKE ?
                LIMIT ?
            """, (document_id, f'%{query}%', limit)).fetchall()
            return [dict(row) for row in rows]

# --- Study Artifacts ---

def create_study_artifact(
    document_id: str,
    artifact_type: str,
    content: str,
    title: str = None,
    source_mode: str = "current_context",
    active_segment_id: str = None,
    query: str = None,
    context_segment_ids: List[str] = None,
    provider: str = None,
    model: str = None,
) -> Dict[str, Any]:
    artifact_id = f"art_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
    now = _now_iso()
    ctx_json = json.dumps(context_segment_ids) if context_segment_ids else None
    
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO study_artifacts (
                id, document_id, artifact_type, title, content, source_mode,
                active_segment_id, query, context_segment_ids_json,
                provider, model, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            artifact_id, document_id, artifact_type, title, content, source_mode,
            active_segment_id, query, ctx_json, provider, model, now, now
        ))
        
    return get_study_artifact(document_id, artifact_id)

def list_study_artifacts(document_id: str) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM study_artifacts WHERE document_id = ? ORDER BY created_at DESC", 
            (document_id,)
        ).fetchall()
        
        artifacts = []
        for row in rows:
            art = dict(row)
            if art.get("context_segment_ids_json"):
                art["context_segment_ids"] = json.loads(art["context_segment_ids_json"])
            artifacts.append(art)
        return artifacts

def get_study_artifact(document_id: str, artifact_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM study_artifacts WHERE id = ? AND document_id = ?", 
            (artifact_id, document_id)
        ).fetchone()
        
        if not row:
            return None
            
        art = dict(row)
        if art.get("context_segment_ids_json"):
            art["context_segment_ids"] = json.loads(art["context_segment_ids_json"])
        return art

def delete_study_artifact(document_id: str, artifact_id: str) -> bool:
    with get_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM study_artifacts WHERE id = ? AND document_id = ?", 
            (artifact_id, document_id)
        )
        return cursor.rowcount > 0

def update_study_artifact_export_path(document_id: str, artifact_id: str, path: str) -> bool:
    with get_connection() as conn:
        cursor = conn.execute(
            "UPDATE study_artifacts SET exported_markdown_path = ?, updated_at = ? WHERE id = ? AND document_id = ?", 
            (path, _now_iso(), artifact_id, document_id)
        )
        return cursor.rowcount > 0
