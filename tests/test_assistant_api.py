"""Tests for the Assistant API endpoints."""

from __future__ import annotations

import os
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))

from unittest import mock

from fastapi.testclient import TestClient
from engine.api.main import app

client = TestClient(app)

def test_assistant_status_unconfigured():
    with mock.patch.dict(os.environ, clear=True):
        if "ZAYN_LLM_API_KEY" in os.environ:
            del os.environ["ZAYN_LLM_API_KEY"]
            
        resp = client.get("/assistant/status")
        assert resp.status_code == 200
        data = resp.json()
        assert data["configured"] is False
        assert "not configured" in data["reason"]

def test_ask_assistant_missing_document():
    with mock.patch.dict(os.environ, {"ZAYN_LLM_API_KEY": "fake_key"}):
        resp = client.post(
            "/documents/doc_does_not_exist/ask",
            json={"question": "What is this?", "mode": "ask"}
        )
        assert resp.status_code == 404

def test_ask_assistant_empty_question():
    resp = client.post(
        "/documents/doc_does_not_exist/ask",
        json={"question": "", "mode": "ask"}
    )
    assert resp.status_code == 400
    assert "question is required" in resp.json()["detail"]

def test_ask_assistant_unconfigured():
    with mock.patch.dict(os.environ, clear=True):
        if "ZAYN_LLM_API_KEY" in os.environ:
            del os.environ["ZAYN_LLM_API_KEY"]
            
        resp = client.post(
            "/documents/doc_123/ask",
            json={"question": "What?", "mode": "ask"}
        )
        assert resp.status_code == 400
        assert "not configured" in resp.json()["detail"]

def main() -> int:
    import sys
    print("Running assistant API tests...")
    test_assistant_status_unconfigured()
    test_ask_assistant_empty_question()
    test_ask_assistant_missing_document()
    test_ask_assistant_unconfigured()
    print("  PASS  all assistant API tests.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())