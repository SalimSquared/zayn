"""Tests for the SQLite Study Artifacts repository."""

from __future__ import annotations

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))

from engine.db.schema import init_db
from engine.db import repository

def test_study_artifacts_crud():
    init_db()
    doc_id = "test_doc_artifacts"
    repository.upsert_document({"document_id": doc_id, "original_filename": "artifacts.pdf"})
    
    # Create
    art = repository.create_study_artifact(
        document_id=doc_id,
        artifact_type="summary",
        content="This is a test summary.",
        title="Test Summary",
        source_mode="whole_document",
        context_segment_ids=["s1", "s2"]
    )
    
    assert art["artifact_type"] == "summary"
    assert art["content"] == "This is a test summary."
    assert art["context_segment_ids"] == ["s1", "s2"]
    
    # List
    arts = repository.list_study_artifacts(doc_id)
    assert len(arts) == 1
    assert arts[0]["id"] == art["id"]
    
    # Get
    fetched = repository.get_study_artifact(doc_id, art["id"])
    assert fetched is not None
    assert fetched["title"] == "Test Summary"
    
    # Export path
    repository.update_study_artifact_export_path(doc_id, art["id"], "/path/to/export.md")
    fetched = repository.get_study_artifact(doc_id, art["id"])
    assert fetched["exported_markdown_path"] == "/path/to/export.md"
    
    # Delete
    deleted = repository.delete_study_artifact(doc_id, art["id"])
    assert deleted is True
    assert len(repository.list_study_artifacts(doc_id)) == 0

def main() -> int:
    print("Running Study Artifact repository tests...")
    test_study_artifacts_crud()
    print("  PASS  all Study Artifact repository tests.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())