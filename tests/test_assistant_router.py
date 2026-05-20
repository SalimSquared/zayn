"""Validation for Zayn Assistant Core routing heuristics."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.assistant.router import route_message  # noqa: E402


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    task_route = route_message(message="I should follow up on this tomorrow.", document_id="doc_1")
    check("router detects action intent", "actionable" in task_route.intents)
    check("router proposes follow-up action", "create_follow_up" in task_route.proposed_action_types)
    check("router includes tasks for action intent", task_route.include_tasks)

    search_route = route_message(message="Search my notes for Islamic education.", document_id="doc_1")
    check("router detects Obsidian search intent", search_route.search_obsidian)
    check("router records obsidian intent", "obsidian_search" in search_route.intents)

    plan_route = route_message(message="Given how I work, what should I focus on today?")
    check("router detects planning intent", "planning" in plan_route.intents)
    check("router strengthens personal context", plan_route.strong_personal_context)
    check("router includes briefing for planning", plan_route.include_briefing)

    drill_route = route_message(message="Quiz me on my weak points.", document_id="doc_1")
    check("router detects drill intent", "study_recall" in drill_route.intents)
    check("router includes weak points", drill_route.include_weak_points)

    default_route = route_message(message="What does this mean?", document_id="doc_1")
    check("router falls back to ask", "ask" in default_route.intents)
    check("document context included when document selected", default_route.include_document_context)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
