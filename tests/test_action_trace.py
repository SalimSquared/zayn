"""Validation for safe assistant context/tool trace metadata."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.api.routes.assistant import _safe_context_trace  # noqa: E402


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    bundle = {
        "intents": ["planning", "obsidian_search"],
        "conversation_summary": "Thread summary",
        "personal_context": "PRIVATE personal context should not appear",
        "learning_profile_content": "PRIVATE profile should not appear",
        "tasks": [{"title": "Email professor"}],
        "weak_points": [{"title": "Mechanism"}],
        "drill_items": [{"question": "Explain mechanism"}],
        "briefing_context": {"sections": []},
        "obsidian_search_results": [{"title": "Note", "path": "Notes/Note.md"}],
        "proposed_action_types": ["create_task"],
        "recent_messages": [{"role": "user", "content": "hello"}],
    }
    trace = _safe_context_trace(bundle, included_ids=["s1", "s2"], profile_id="deep_learning")
    serialized = str(trace).lower()

    check("trace includes router intents", trace["router_intents"] == ["planning", "obsidian_search"])
    check("trace counts document context", trace["document_context_count"] == 2)
    check("trace counts tasks", trace["tasks_included_count"] == 1)
    check("trace counts obsidian results", trace["obsidian_search_results_count"] == 1)
    check("trace reports personal context as boolean", trace["personal_context_used"] is True)
    check("trace does not include private content", "private personal context" not in serialized)
    check("trace does not include api keys", "api_key" not in serialized)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
