"""Validation for document-scoped conversation API flow."""

from __future__ import annotations

import json
import os
import sys
import tempfile
from pathlib import Path
from unittest import mock

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name


def main() -> int:
    from fastapi.testclient import TestClient

    from engine.api.main import app
    from engine.db.schema import init_db
    from engine.db.repository import upsert_document

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    doc_id = "doc_api_conversation"
    init_db()
    extracted = Path(_TEST_DATA_DIR.name) / "doc.json"
    parsed = {
        "document": {"title": "Conversation Fixture"},
        "segments": [
            {
                "id": "p1_b1_s1",
                "page_number": 1,
                "block_id": "b1",
                "segment_index": 1,
                "original_text": "This document explains the benefit of structured study.",
                "is_skipped": False,
            }
        ],
    }
    extracted.write_text(json.dumps(parsed), encoding="utf-8")
    upsert_document({
        "document_id": doc_id,
        "original_filename": "Conversation Fixture.pdf",
        "stored_pdf_path": str(Path(_TEST_DATA_DIR.name) / "doc.pdf"),
        "extracted_json_path": str(extracted),
        "parser": "pymupdf",
        "page_count": 1,
        "block_count": 1,
        "segment_count": 1,
    })

    client = TestClient(app)

    resp = client.get(f"/documents/{doc_id}/conversations")
    check("list conversations returns 200", resp.status_code == 200)
    conversations = resp.json().get("conversations", [])
    check("default conversation is created", len(conversations) == 1)
    conv_id = conversations[0]["id"]
    resp = client.get("/assistant/learning-profiles/status")
    check("learning profile status endpoint returns 200", resp.status_code == 200)
    if resp.status_code == 200:
        check("learning profile status omits full profile content",
              "content" not in resp.json()["profiles"]["deep_learning"])

    with mock.patch(
        "engine.api.routes.assistant.get_assistant_status",
        return_value={
            "configured": True,
            "provider": "test",
            "model": "test-model",
            "reason": "",
        },
    ), mock.patch(
        "engine.api.routes.assistant.generate_chat_response",
        return_value="The benefit is a clearer study map.",
    ), mock.patch(
        "engine.api.routes.assistant._mirror_if_enabled",
        return_value=None,
    ):
        resp = client.post(
            f"/documents/{doc_id}/conversations/{conv_id}/messages",
            json={"question": "What is the benefit of this document?", "mode": "ask"},
        )
    check("posting a message returns 200", resp.status_code == 200)
    body = resp.json()
    check("response returns canonical messages", len(body.get("messages", [])) == 2)
    roles = [m["role"] for m in body.get("messages", [])]
    check("user message appears once", roles.count("user") == 1)
    check("assistant message appears once", roles.count("assistant") == 1)
    check("conversation title generated locally",
          body.get("conversation", {}).get("title", "").startswith("What is the benefit"))
    check("ask response includes learning profile",
          body.get("learning_profile") in {"deep_learning", "academic_study"})
    trace = body.get("context_trace", {})
    check("ask response includes safe context trace",
          trace.get("document_context_count") == 1 and "personal_context_used" in trace)
    assistant_messages = [m for m in body.get("messages", []) if m.get("role") == "assistant"]
    check("assistant message stores context trace",
          bool(assistant_messages[0].get("metadata", {}).get("context_trace")))
    check("context trace does not expose profile contents",
          "working_with_salim" not in json.dumps(trace).lower())

    with mock.patch(
        "engine.assistant.memory.generate_chat_response",
        return_value="## Thread focus\n\nBenefit of structured study.",
    ):
        resp = client.post(
            f"/documents/{doc_id}/conversations/{conv_id}/summary",
            json={"force": True},
        )
    check("refresh summary returns 200", resp.status_code == 200)
    check("summary response has content", bool(resp.json().get("summary")))

    resp = client.post(f"/documents/{doc_id}/workspace-memory/refresh")
    check("workspace memory refresh returns 200", resp.status_code == 200)
    check("workspace memory includes summary", "summary" in resp.json().get("memory", {}))

    resp = client.post(f"/documents/{doc_id}/conversations", json={"title": "Second line"})
    check("create second conversation returns 200", resp.status_code == 200)
    second_id = resp.json()["conversation"]["id"]
    resp = client.get(f"/documents/{doc_id}/conversations/{second_id}/messages")
    check("new conversation starts empty",
          resp.status_code == 200 and resp.json().get("messages") == [])

    # Delete via API
    resp = client.delete(f"/documents/{doc_id}/conversations/{second_id}")
    check("DELETE conversation returns 200", resp.status_code == 200)
    check("DELETE response reports ok", resp.json().get("status") == "ok")
    check("DELETE response includes deleted id", resp.json().get("deleted") == second_id)

    # Deleted conversation is gone
    resp = client.get(f"/documents/{doc_id}/conversations/{second_id}/messages")
    check("deleted conversation 404s", resp.status_code == 404)

    # Delete non-existent conversation returns 404
    resp = client.delete(f"/documents/{doc_id}/conversations/no-such-id")
    check("DELETE non-existent returns 404", resp.status_code == 404)

    # After deleting second, first still listed
    resp = client.get(f"/documents/{doc_id}/conversations")
    remaining = resp.json().get("conversations", [])
    check("one conversation remains after delete", len(remaining) == 1)
    check("remaining conversation is the original", remaining[0]["id"] == conv_id)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
