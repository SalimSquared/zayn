"""Validation for document-scoped conversation storage."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.storage import conversation_store  # noqa: E402


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    doc_id = "doc_test"
    conv = conversation_store.create_conversation(doc_id)
    check("conversation belongs to document", conv["document_id"] == doc_id)
    check("conversation starts empty", conv["messages"] == [])

    user = conversation_store.append_message(
        doc_id,
        conv["id"],
        role="user",
        content="What is the benefit of this document for my study plan?",
        context_segment_ids=["p1_b1_s1"],
    )
    assistant = conversation_store.append_message(
        doc_id,
        conv["id"],
        role="assistant",
        content="It gives you a map of the subject.",
        context_segment_ids=["p1_b1_s1"],
    )
    loaded = conversation_store.get_conversation(doc_id, conv["id"])
    check("messages append in order",
          [m["id"] for m in loaded["messages"]] == [user["id"], assistant["id"]])
    check("title is generated from first user message",
          loaded["title"].startswith("What is the benefit"))

    listed = conversation_store.list_conversations(doc_id)
    check("list reports one conversation", len(listed) == 1)
    check("list includes message count", listed[0]["message_count"] == 2)

    renamed = conversation_store.rename_conversation(doc_id, conv["id"], "Benefits")
    check("conversation can be renamed", renamed["title"] == "Benefits")

    recent = conversation_store.recent_messages(doc_id, conv["id"], limit=1)
    check("recent_messages respects limit", len(recent) == 1 and recent[0]["role"] == "assistant")

    deleted = conversation_store.delete_conversation(doc_id, conv["id"])
    check("conversation can be deleted", deleted)
    check("deleted conversation is gone",
          conversation_store.get_conversation(doc_id, conv["id"]) is None)

    # Two conversations: delete one, other survives
    doc2 = "doc_two_convs"
    conv_a = conversation_store.create_conversation(doc2)
    conv_b = conversation_store.create_conversation(doc2)
    conversation_store.delete_conversation(doc2, conv_a["id"])
    listed2 = conversation_store.list_conversations(doc2)
    check("delete one of two leaves the other", len(listed2) == 1 and listed2[0]["id"] == conv_b["id"])
    check("deleted conversation file is gone",
          conversation_store.get_conversation(doc2, conv_a["id"]) is None)

    # Delete a non-existent ID returns False
    missing = conversation_store.delete_conversation(doc_id, "no-such-id")
    check("delete missing conversation returns False", not missing)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
