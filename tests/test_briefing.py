"""Validation for local Morning Briefing aggregation."""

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

from engine.assistant import briefing  # noqa: E402
from engine.storage import task_store  # noqa: E402


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    with mock.patch("engine.assistant.briefing.apple_calendar.list_events", return_value=[]), mock.patch(
        "engine.assistant.briefing.apple_reminders_module.list_reminders",
        return_value=[],
    ):
        empty = briefing.build_today_briefing()
    check("briefing returns ok without local data", empty["status"] == "ok")
    check("briefing has markdown", "# Morning Briefing" in empty["markdown"])
    check("briefing has spoken text", empty["spoken_text"].startswith("Good morning, Salim."))

    task_store.create_task(
        title="Email professor about placement",
        description="Follow up on the local task foundation.",
        priority="high",
        due_date=empty["date"],
        document_id="doc_1",
    )
    with mock.patch(
        "engine.assistant.briefing._recent_documents",
        return_value=[{"document_id": "doc_1", "original_filename": "Research Plan.pdf"}],
    ), mock.patch(
        "engine.assistant.briefing._recent_conversations",
        return_value=[{"id": "conv_1", "document_id": "doc_1", "title": "Placement thread", "document_title": "Research Plan.pdf"}],
    ), mock.patch(
        "engine.assistant.briefing._recent_artifacts",
        return_value=[{"id": "art_1", "title": "Placement notes"}],
    ), mock.patch(
        "engine.assistant.briefing.apple_calendar.list_events",
        return_value=[{"id": "evt_1", "title": "Seminar", "start": "10:00"}],
    ), mock.patch(
        "engine.assistant.briefing.apple_reminders_module.list_reminders",
        return_value=[{"id": "rem_1", "title": "Email professor"}],
    ):
        full = briefing.build_today_briefing()

    check("open task counted", full["source_counts"]["open_tasks"] == 1)
    check("high priority task counted", full["source_counts"]["high_priority_tasks"] == 1)
    check("due today counted", full["source_counts"]["due_today"] == 1)
    check("recent document included", "Research Plan.pdf" in full["markdown"])
    check("recent conversation included", "Placement thread" in full["markdown"])
    check("task title appears in spoken briefing", "Email professor about placement" in full["spoken_text"])
    check("calendar context counted", full["source_counts"]["apple_calendar_events"] == 1)
    check("reminder context counted", full["source_counts"]["apple_reminders"] == 1)
    check("briefing does not leak api keys", "api_key" not in full["markdown"].lower())

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
