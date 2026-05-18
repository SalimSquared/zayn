"""Validation for conversation and workspace memory."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.assistant import memory  # noqa: E402
from engine.storage import conversation_store, workspace_memory  # noqa: E402


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    doc_id = "doc_memory"
    conv = conversation_store.create_conversation(doc_id)
    for i in range(7):
        conversation_store.append_message(doc_id, conv["id"], role="user", content=f"Question {i}?")
        conversation_store.append_message(doc_id, conv["id"], role="assistant", content=f"Answer {i}.")

    loaded = conversation_store.get_conversation(doc_id, conv["id"])
    check("long conversation needs summary", conversation_store.needs_summary(loaded, threshold=12))

    summary = memory.heuristic_conversation_summary(loaded)
    updated = conversation_store.update_conversation_summary(
        doc_id,
        conv["id"],
        summary=summary,
        memory_items=[],
    )
    check("summary is stored", bool(updated["summary"]))
    check("last summarized message is tracked",
          updated["last_summarized_message_id"] == updated["messages"][-1]["id"])
    check("summarized conversation no longer needs summary",
          not conversation_store.needs_summary(updated, threshold=12))

    workspace = memory.build_workspace_memory(doc_id)
    check("workspace memory is saved", workspace["document_id"] == doc_id)
    check("workspace memory includes conversation title",
          updated["title"] in workspace["summary"])
    check("workspace memory is retrievable",
          workspace_memory.get_workspace_memory(doc_id)["summary"] == workspace["summary"])

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
