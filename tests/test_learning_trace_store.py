"""Validation for document-scoped miss list and drill queue storage."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.storage import learning_trace_store  # noqa: E402


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    doc_id = "doc_trace/unsafe"
    trace = learning_trace_store.get_trace(doc_id)
    check("missing trace returns default", trace["document_id"] == doc_id)
    check("default weak list is empty", trace["weak_points"] == [])

    weak = learning_trace_store.create_weak_point(
        doc_id,
        title="Mechanism vs regulation",
        description="User mixes up how something happens versus how it is controlled.",
        source_conversation_id="conv_1",
        source_message_ids=["msg_1"],
        source_segment_ids=["seg_1"],
        learning_profile="academic_study",
        mastery="weak",
        tags=["contrast_pair"],
    )
    check("weak point created", weak["title"] == "Mechanism vs regulation")
    check("source conversation preserved", weak["source_conversation_id"] == "conv_1")
    check("source messages preserved", weak["source_message_ids"] == ["msg_1"])

    updated = learning_trace_store.update_weak_point(
        doc_id,
        weak["id"],
        {"mastery": "solid", "status": "closed"},
    )
    check("weak point can be marked solid", updated["mastery"] == "solid")
    check("solid weak point is not prioritized",
          learning_trace_store.open_weak_points(doc_id) == [])

    learning_trace_store.update_weak_point(doc_id, weak["id"], {"mastery": "weak", "status": "open"})
    drill = learning_trace_store.create_drill_item(
        doc_id,
        weak_point_id=weak["id"],
        question="What is the difference between mechanism and regulation?",
        expected_answer="Mechanism is how; regulation is control.",
    )
    check("drill item created", drill["weak_point_id"] == weak["id"])
    check("queued drill is prioritized",
          learning_trace_store.queued_drills(doc_id)[0]["id"] == drill["id"])

    answered = learning_trace_store.update_drill_item(
        doc_id,
        drill["id"],
        {"status": "missed", "last_answer": "Not sure"},
    )
    check("drill answer can be marked missed", answered["status"] == "missed")

    deleted = learning_trace_store.delete_weak_point(doc_id, weak["id"])
    check("weak point can be deleted", deleted)
    trace = learning_trace_store.get_trace(doc_id)
    check("deleting weak point removes its drills", trace["drill_items"] == [])
    check("trace path sanitizes document id", "/" not in learning_trace_store.trace_path(doc_id).name)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
