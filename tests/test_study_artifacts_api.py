"""Tests for Study Artifacts API."""

import sys
import tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))

import os
from unittest import mock
from fastapi.testclient import TestClient

_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.api.main import app
from engine.db.schema import init_db
from engine.db import repository

client = TestClient(app)

def test_study_artifacts_api():
    init_db()
    doc_id = "test_artifact_doc"
    
    # Setup document
    repository.upsert_document({"document_id": doc_id, "original_filename": "artifact_test.pdf"})
    
    # List empty
    resp = client.get(f"/documents/{doc_id}/artifacts")
    assert resp.status_code == 200
    assert len(resp.json()) == 0

    resp = client.post(f"/documents/{doc_id}/artifacts", json={
        "conversation_id": "conv_test",
        "type": "note",
        "title": "A useful note",
        "content_markdown": "This came from a Zayn answer.",
        "source_message_ids": ["msg_test"],
    })
    assert resp.status_code == 200
    artifact = resp.json()["artifact"]
    assert artifact["type"] == "note"
    assert artifact["conversation_id"] == "conv_test"
    assert artifact["source_message_ids"] == ["msg_test"]

    resp = client.get(f"/documents/{doc_id}/artifacts?type=note")
    assert resp.status_code == 200
    assert len(resp.json()) == 1

    resp = client.get(f"/documents/{doc_id}/artifacts/{artifact['id']}/markdown")
    assert resp.status_code == 200
    assert "type: zayn-artifact" in resp.json()["markdown"]
    
    # Try generating without API key -> should fail gracefully
    with mock.patch.dict(os.environ, clear=True):
        if "ZAYN_LLM_API_KEY" in os.environ:
            del os.environ["ZAYN_LLM_API_KEY"]
            
        resp = client.post(f"/documents/{doc_id}/artifacts/generate", json={
            "artifact_type": "summary",
            "source_mode": "whole_document"
        })
        assert resp.status_code == 400
        assert any(
            text in resp.json()["detail"].lower()
            for text in ["not configured", "no extracted document context"]
        )
    
    # Test invalid artifact type
    with mock.patch.dict(os.environ, {"ZAYN_LLM_API_KEY": "fake_key"}):
        resp = client.post(f"/documents/{doc_id}/artifacts/generate", json={
            "artifact_type": "invalid_type",
            "source_mode": "whole_document"
        })
        assert resp.status_code == 400
        assert "Invalid artifact_type" in resp.json()["detail"]

def main() -> int:
    print("Running Study Artifact API tests...")
    test_study_artifacts_api()
    print("  PASS  all Study Artifact API tests.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
