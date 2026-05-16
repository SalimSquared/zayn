"""Tests for the SQLite database repository."""

from __future__ import annotations

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))

from engine.db.schema import init_db
from engine.db import repository

# Ensure DB is initialized before tests
init_db()

def test_document_upsert_and_get():
    doc = {
        "document_id": "test_doc_1",
        "original_filename": "test.pdf",
        "stored_pdf_path": "data/documents/original/test_doc_1.pdf",
        "extracted_json_path": "data/documents/extracted_json/test_doc_1.json",
        "parser": "pymupdf",
        "page_count": 5,
        "block_count": 20,
        "segment_count": 100
    }
    
    repository.upsert_document(doc)
    fetched = repository.get_document("test_doc_1")
    
    assert fetched is not None
    assert fetched["document_id"] == "test_doc_1"
    assert fetched["page_count"] == 5

def test_reading_progress():
    doc_id = "test_doc_2"
    repository.upsert_document({"document_id": doc_id, "original_filename": "progress.pdf"})
    
    repository.save_reading_progress(doc_id, "seg_5", 4, 1.25)
    prog = repository.get_reading_progress(doc_id)
    
    assert prog is not None
    assert prog["active_segment_id"] == "seg_5"
    assert prog["playback_rate"] == 1.25

def test_notes_and_highlights():
    doc_id = "test_doc_3"
    repository.upsert_document({"document_id": doc_id, "original_filename": "notes.pdf"})
    
    # Notes
    note = repository.create_note(doc_id, "A great note", "seg_1")
    assert note["content"] == "A great note"
    
    updated = repository.update_note(note["id"], "An updated note")
    assert updated["content"] == "An updated note"
    
    notes = repository.get_notes(doc_id)
    assert len(notes) == 1
    
    repository.delete_note(note["id"])
    assert len(repository.get_notes(doc_id)) == 0
    
    # Highlights
    hl = repository.create_highlight(doc_id, "seg_2", "gold", "Important!")
    assert hl["color"] == "gold"
    assert hl["segment_id"] == "seg_2"
    
    highlights = repository.get_highlights(doc_id)
    assert len(highlights) == 1
    
    repository.delete_highlight(hl["id"])
    assert len(repository.get_highlights(doc_id)) == 0

def test_assistant_messages():
    import uuid
    doc_id = f"test_doc_4_{uuid.uuid4().hex}"
    repository.upsert_document({"document_id": doc_id, "original_filename": "assistant.pdf"})
    
    msg = repository.save_assistant_message(
        document_id=doc_id,
        role="user",
        content="What is this?",
        active_segment_id="seg_1",
        context_segment_ids=["seg_1", "seg_2"]
    )
    assert msg["content"] == "What is this?"
    assert msg["context_segment_ids"] == ["seg_1", "seg_2"]
    
    msgs = repository.get_assistant_messages(doc_id)
    assert len(msgs) == 1

def main() -> int:
    import sys
    print("Running DB repository tests...")
    test_document_upsert_and_get()
    test_reading_progress()
    test_notes_and_highlights()
    test_assistant_messages()
    print("  PASS  all DB repository tests.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())