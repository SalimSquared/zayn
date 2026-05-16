"""Tests for Workspace API endpoints."""

from __future__ import annotations

import sys
from pathlib import Path

# Add repo root to path
sys.path.insert(0, str(Path(__file__).parents[1]))

from fastapi.testclient import TestClient
from engine.api.main import app
from engine.db.schema import init_db
from engine.db import repository

client = TestClient(app)

def test_progress_api():
    init_db()
    # Ensure doc exists
    repository.upsert_document({"document_id": "api_doc_1", "original_filename": "api.pdf"})
    
    # Save progress
    resp = client.post("/documents/api_doc_1/progress", json={
        "active_segment_id": "s1",
        "current_segment_index": 0,
        "playback_rate": 1.5
    })
    assert resp.status_code == 200
    assert resp.json()["active_segment_id"] == "s1"
    
    # Get progress
    resp = client.get("/documents/api_doc_1/progress")
    assert resp.status_code == 200
    assert resp.json()["playback_rate"] == 1.5

def test_notes_api():
    init_db()
    repository.upsert_document({"document_id": "api_doc_2", "original_filename": "notes.pdf"})
    
    # Create note
    resp = client.post("/documents/api_doc_2/notes", json={
        "segment_id": "s10",
        "content": "API Note"
    })
    assert resp.status_code == 200
    note_id = resp.json()["id"]
    
    # Get notes
    resp = client.get("/documents/api_doc_2/notes")
    assert resp.status_code == 200
    assert len(resp.json()) > 0
    assert resp.json()[0]["content"] == "API Note"
    
    # Delete note
    resp = client.delete(f"/documents/api_doc_2/notes/{note_id}")
    assert resp.status_code == 200

def test_highlights_api():
    init_db()
    repository.upsert_document({"document_id": "api_doc_3", "original_filename": "hl.pdf"})
    
    # Create highlight
    resp = client.post("/documents/api_doc_3/highlights", json={
        "segment_id": "s20",
        "color": "gold"
    })
    assert resp.status_code == 200
    hl_id = resp.json()["id"]
    
    # Get highlights
    resp = client.get("/documents/api_doc_3/highlights")
    assert resp.status_code == 200
    assert len(resp.json()) > 0
    assert resp.json()[0]["segment_id"] == "s20"

def main() -> int:
    print("Running workspace API tests...")
    test_progress_api()
    test_notes_api()
    test_highlights_api()
    print("  PASS  all workspace API tests.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())