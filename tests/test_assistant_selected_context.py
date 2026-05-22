"""Validation for selected reader context passed through the assistant pipeline.

Run from the repo root:

    python3.11 tests/test_assistant_selected_context.py
"""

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

from engine.assistant.prompting import build_assistant_prompts  # noqa: E402


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    # ── prompting layer ──────────────────────────────────────────────────────

    passage = "The soul is not divisible, for divisibility requires spatial extension."
    selected = {
        "type": "reader_selection",
        "text": passage,
        "document_id": "doc_test",
        "segment_ids": ["p3_b1_s2"],
        "page_start": 3,
        "page_end": 3,
        "block_ids": ["p3_b1"],
        "char_count": len(passage),
        "source_label": "Selected passage",
    }

    _, _, user_prompt = build_assistant_prompts(
        mode="ask",
        document_title="Kitab al-Amanat",
        context_text="[p3_b1_s2] The soul is not divisible.",
        question="What does this mean?",
        selected_context=selected,
    )

    check("selected passage text appears in user prompt", passage in user_prompt)
    check("prompt labels it as selected passage", "Selected passage from document" in user_prompt)
    check("page location is shown for single-page selection", "(page 3)" in user_prompt)
    check("passage comes before document context",
          user_prompt.index("Selected passage from document") < user_prompt.index("Document Context"))
    check("prompt instructs to use passage as primary context",
          "primary context" in user_prompt)
    check("prompt warns not to quote passage verbatim",
          "Do not repeat the passage back verbatim" in user_prompt)

    # Multi-page range label
    selected_multi = dict(selected, page_start=3, page_end=5)
    _, _, prompt_multi = build_assistant_prompts(
        mode="ask",
        document_title="Kitab al-Amanat",
        context_text="[p3_b1_s2] The soul is not divisible.",
        question="What does this mean?",
        selected_context=selected_multi,
    )
    check("multi-page range shows page span", "(pages 3–5)" in prompt_multi)

    # No selected context → passage block absent
    _, _, prompt_no_sel = build_assistant_prompts(
        mode="ask",
        document_title="Kitab al-Amanat",
        context_text="[p3_b1_s2] The soul is not divisible.",
        question="What does this mean?",
        selected_context=None,
    )
    check("no selected context → passage block absent",
          "Selected passage from document" not in prompt_no_sel)

    # Empty text in selected context is ignored
    selected_empty = dict(selected, text="  ")
    _, _, prompt_empty = build_assistant_prompts(
        mode="ask",
        document_title="Kitab al-Amanat",
        context_text="[p3_b1_s2] The soul is not divisible.",
        question="What does this mean?",
        selected_context=selected_empty,
    )
    check("empty selected text → passage block absent",
          "Selected passage from document" not in prompt_empty)

    # ── API route ────────────────────────────────────────────────────────────

    from fastapi.testclient import TestClient
    from engine.api.main import app
    from engine.db.schema import init_db
    from engine.db.repository import upsert_document
    from engine.storage import conversation_store

    init_db()
    doc_id = "doc_selected_ctx"
    extracted = Path(_TEST_DATA_DIR.name) / "doc_sel.json"
    parsed = {
        "document": {"title": "Selected Context Fixture"},
        "segments": [
            {
                "id": "p3_b1_s2",
                "page_number": 3,
                "block_id": "p3_b1",
                "segment_index": 1,
                "original_text": "The soul is not divisible.",
                "is_skipped": False,
            }
        ],
    }
    extracted.write_text(json.dumps(parsed), encoding="utf-8")
    upsert_document({
        "document_id": doc_id,
        "original_filename": "Selected Context Fixture.pdf",
        "stored_pdf_path": str(Path(_TEST_DATA_DIR.name) / "doc.pdf"),
        "extracted_json_path": str(extracted),
        "parser": "pymupdf",
        "page_count": 5,
        "block_count": 1,
        "segment_count": 1,
    })

    client = TestClient(app)
    resp = client.get(f"/documents/{doc_id}/conversations")
    conv_id = resp.json()["conversations"][0]["id"]

    captured_prompt: list[str] = []

    def fake_generate(system_prompt: str, user_prompt: str, **_kwargs: object) -> str:
        captured_prompt.append(user_prompt)
        return "The soul transcends material division."

    with mock.patch(
        "engine.api.routes.assistant.get_assistant_status",
        return_value={"configured": True, "provider": "test", "model": "test-model", "reason": ""},
    ), mock.patch(
        "engine.api.routes.assistant.generate_chat_response",
        side_effect=fake_generate,
    ), mock.patch(
        "engine.api.routes.assistant._mirror_if_enabled",
        return_value=None,
    ):
        resp = client.post(
            f"/documents/{doc_id}/conversations/{conv_id}/messages",
            json={
                "question": "What does this mean?",
                "mode": "ask",
                "selected_context": {
                    "type": "reader_selection",
                    "text": passage,
                    "document_id": doc_id,
                    "segment_ids": ["p3_b1_s2"],
                    "page_start": 3,
                    "page_end": 3,
                    "block_ids": ["p3_b1"],
                    "char_count": len(passage),
                    "source_label": "Selected passage",
                },
            },
        )

    check("API accepts selected_context in request body", resp.status_code == 200)
    check("selected passage reached the prompt builder",
          len(captured_prompt) == 1 and passage in captured_prompt[0])
    check("page location appears in the prompt sent to LLM",
          "(page 3)" in (captured_prompt[0] if captured_prompt else ""))

    user_messages = [m for m in resp.json().get("messages", []) if m["role"] == "user"]
    check("user message is stored", len(user_messages) == 1)
    check("user message metadata records selected_context",
          "selected_context" in user_messages[0].get("metadata", {}))

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
