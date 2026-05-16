"""Tests for document search API endpoint."""

import os
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))

from fastapi.testclient import TestClient
from engine.api.main import app
from engine.db.schema import init_db
from engine.db import repository

client = TestClient(app)

def test_document_search_api():
    init_db()
    doc_id = "test_api_search_doc_1"
    
    segments = [
        {
            "id": "s1",
            "page_number": 1,
            "block_id": "b1",
            "segment_index": 1,
            "clean_tts_text": "This document discusses the hijrah.",
            "is_skipped": False
        },
        {
            "id": "s2",
            "page_number": 1,
            "block_id": "b2",
            "segment_index": 2,
            "original_text": "Another sentence about tawhid.",
            "is_skipped": False
        }
    ]
    
    repository.upsert_document({"document_id": doc_id, "original_filename": "search.pdf"})
    repository.rebuild_segment_index(doc_id, segments)
    
    # Valid search
    resp = client.get(f"/documents/{doc_id}/search?q=hijrah")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["results"]) == 1
    assert data["results"][0]["segment_id"] == "s1"
    
    # Empty query
    resp = client.get(f"/documents/{doc_id}/search?q=   ")
    assert resp.status_code == 400

def main() -> int:
    print("Running document search API tests...")
    test_document_search_api()
    print("  PASS  all document search API tests.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())