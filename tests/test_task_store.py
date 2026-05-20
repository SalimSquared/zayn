"""Validation for local Zayn task storage."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.storage import task_store  # noqa: E402


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    task = task_store.create_task(
        title="Email professor about placement",
        description="Follow up on the research placement idea.",
        kind="follow_up",
        priority="high",
        document_id="doc_1",
        conversation_id="conv_1",
        source_message_ids=["msg_1"],
        tags=["from_zayn"],
    )
    check("task created", task["title"] == "Email professor about placement")
    check("source message preserved", task["source_message_ids"] == ["msg_1"])
    check("task is document-linked", task["document_id"] == "doc_1")

    open_tasks = task_store.list_tasks(open_only=True)
    check("open task appears in open list", len(open_tasks) == 1)
    check("document filter works", task_store.list_tasks(document_id="doc_1")[0]["id"] == task["id"])

    completed = task_store.complete_task(task["id"])
    check("task can be completed", completed["status"] == "completed")
    check("completed timestamp set", bool(completed["completed_at"]))

    reopened = task_store.update_task(task["id"], {"status": "open", "priority": "low"})
    check("task can reopen", reopened["status"] == "open")
    check("priority can update", reopened["priority"] == "low")

    deleted = task_store.delete_task(task["id"])
    check("task can be deleted", deleted)
    check("deleted task is gone", task_store.get_task(task["id"]) is None)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

