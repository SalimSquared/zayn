"""Tests for SQLite FTS5 search indexing."""

import os
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))

from engine.db.schema import init_db
from engine.db import repository

def test_search_index_rebuild_and_search():
    init_db()
    doc_id = "test_search_doc_1"
    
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
        },
        {
            "id": "s3",
            "page_number": 2,
            "block_id": "b3",
            "segment_index": 1,
            "original_text": "This one is skipped.",
            "is_skipped": True
        }
    ]
    
    repository.rebuild_segment_index(doc_id, segments)
    
    # Search for "hijrah"
    res1 = repository.search_document_segments(doc_id, "hijrah")
    assert len(res1) == 1
    assert res1[0]["segment_id"] == "s1"
    
    # Search for "tawhid"
    res2 = repository.search_document_segments(doc_id, "tawhid")
    assert len(res2) == 1
    assert res2[0]["segment_id"] == "s2"
    
    # Skipped segments are not indexed
    res3 = repository.search_document_segments(doc_id, "skipped")
    assert len(res3) == 0

def test_empty_query():
    init_db()
    res = repository.search_document_segments("test_search_doc_1", "   ")
    assert len(res) == 0

def main() -> int:
    print("Running search index tests...")
    test_search_index_rebuild_and_search()
    test_empty_query()
    print("  PASS  all search index tests.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())