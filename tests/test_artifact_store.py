"""Validation for document-scoped artifact storage."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.storage import artifact_store  # noqa: E402


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    artifact = artifact_store.create_artifact(
        document_id="doc_artifacts",
        conversation_id="conv_123",
        artifact_type="claim_map",
        title="Benefit / Claims?",
        content_markdown="## Claim\n\nThe document helps.",
        source_message_ids=["msg_1"],
        metadata={"learning_profile": "deep_learning"},
    )
    check("artifact belongs to document", artifact["document_id"] == "doc_artifacts")
    check("artifact type is stored", artifact["type"] == "claim_map")
    check("source message ids are preserved", artifact["source_message_ids"] == ["msg_1"])

    listed = artifact_store.list_artifacts("doc_artifacts")
    check("artifact appears in document list", len(listed) == 1)
    check("list exposes markdown content", "The document helps" in listed[0]["content_markdown"])

    fetched = artifact_store.get_artifact("doc_artifacts", artifact["id"])
    check("artifact can be read", fetched is not None and fetched["id"] == artifact["id"])

    updated = artifact_store.update_artifact(
        "doc_artifacts",
        artifact["id"],
        title="Updated",
        content_markdown="Updated content",
    )
    check("artifact can be updated", updated["title"] == "Updated")
    check("markdown file is updated",
          artifact_store.artifact_markdown_path("doc_artifacts", artifact["id"]).read_text(encoding="utf-8") == "Updated content")

    markdown = artifact_store.artifact_markdown(updated)
    check("artifact markdown has frontmatter", "type: zayn-artifact" in markdown)
    check("artifact markdown records learning profile", "learning_profile: deep_learning" in markdown)

    deleted = artifact_store.delete_artifact("doc_artifacts", artifact["id"])
    check("artifact can be deleted", deleted)
    check("deleted artifact is gone", artifact_store.get_artifact("doc_artifacts", artifact["id"]) is None)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
