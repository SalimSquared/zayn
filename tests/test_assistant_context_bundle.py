"""Validation for bounded assistant context bundles."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path
from unittest import mock

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.assistant.router import build_context_bundle  # noqa: E402
from engine.storage import learning_trace_store, task_store  # noqa: E402


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    for index in range(12):
        task_store.create_task(title=f"Open task {index}", document_id="doc_1" if index < 6 else None)
    learning_trace_store.create_weak_point("doc_1", title="Mechanism vs regulation", mastery="weak")
    learning_trace_store.create_drill_item("doc_1", question="Define mechanism.", expected_answer="How it happens.")

    with mock.patch(
        "engine.assistant.router.search_vault",
        return_value={
            "status": "ok",
            "results": [
                {"title": "Islamic Education", "relative_path": "Notes/Education.md", "snippet": "A local note."}
            ],
        },
    ), mock.patch(
        "engine.assistant.router.build_today_briefing",
        return_value={"sections": [{"title": "Today's Focus", "items": [{"text": "One open loop."}]}]},
    ):
        bundle = build_context_bundle(
            message="Given how I work, search my notes and quiz me on weak points today.",
            document_id="doc_1",
            conversation_id="conv_1",
            personal_context="private context " * 2000,
            learning_profile_content="learning profile",
            document_context="[seg] document text",
            conversation_summary="Thread summary",
            recent_messages=[{"role": "user", "content": f"old {i}"} for i in range(14)],
        )

    check("bundle includes planning intent", "planning" in bundle["intents"])
    check("bundle includes obsidian results", bundle["obsidian_search_results"][0]["relative_path"] == "Notes/Education.md")
    check("bundle includes briefing context", bundle["briefing_context"]["sections"][0]["title"] == "Today's Focus")
    check("bundle includes bounded tasks", 0 < len(bundle["tasks"]) <= 8)
    check("bundle includes weak points", bundle["weak_points"][0]["title"] == "Mechanism vs regulation")
    check("bundle includes queued drills", bundle["drill_items"][0]["question"] == "Define mechanism.")
    check("recent messages are limited", len(bundle["recent_messages"]) == 10)
    check("personal context is bounded", len(bundle["personal_context"]) <= 12000)
    check("bundle does not add api keys", "api_key" not in str(bundle).lower())

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
