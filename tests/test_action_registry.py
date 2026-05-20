"""Validation for the local action registry and executor."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.actions.executor import execute_action  # noqa: E402
from engine.actions.registry import list_action_definitions  # noqa: E402
from engine.storage import action_store, task_store  # noqa: E402


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    definitions = list_action_definitions()
    check("create_task action is registered", any(d["type"] == "create_task" for d in definitions))

    action = action_store.create_action(
        action_type="create_task",
        title="Email professor",
        description="A local task proposal.",
        payload={"title": "Email professor", "document_id": "doc_1"},
        source={"document_id": "doc_1", "conversation_id": "conv_1", "source_message_ids": ["msg_1"]},
    )
    check("action starts proposed", action["status"] == "proposed")
    check("proposal did not create a task", task_store.list_tasks() == [])

    result = execute_action(action)
    task = result["task"]
    check("confirm execution creates task", task["title"] == "Email professor")
    check("task source document preserved", task["document_id"] == "doc_1")
    check("task source message preserved", task["source_message_ids"] == ["msg_1"])

    canceled = action_store.cancel_action(action["id"])
    check("action can be canceled", canceled["status"] == "canceled")

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

