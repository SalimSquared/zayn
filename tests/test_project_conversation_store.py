"""Validation for project-scoped conversation storage."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))


def main() -> int:
    tmp_ctx = tempfile.TemporaryDirectory()
    os.environ["ZAYN_DATA_DIR"] = tmp_ctx.name

    from engine.storage import conversation_store

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    doc_conv = conversation_store.create_conversation("doc_alpha", title="Document chat")
    project_conv = conversation_store.create_project_conversation("project_alpha", title="Project chat")
    check("document-scoped conversation still works", doc_conv["scope"] == "document")
    check("project-scoped conversation can be created", project_conv["scope"] == "project")
    check("project_id stored", project_conv["project_id"] == "project_alpha")

    conversation_store.append_message(
        conversation_store.project_scope_id("project_alpha"),
        project_conv["id"],
        role="user",
        content="What is this project about?",
        scope="project",
        project_id="project_alpha",
    )
    reloaded = conversation_store.get_project_conversation("project_alpha", project_conv["id"])
    check("project message persisted", len(reloaded.get("messages", [])) == 1)
    check("project message has project id", reloaded["messages"][0]["project_id"] == "project_alpha")

    listed = conversation_store.list_project_conversations("project_alpha")
    check("listing project conversations includes project chat", len(listed) == 1 and listed[0]["id"] == project_conv["id"])
    check("listing project conversations excludes document chats", all(item.get("document_id") != "doc_alpha" for item in listed))

    old = conversation_store.get_conversation("doc_alpha", doc_conv["id"])
    check("backward compatibility with old conversations", old is not None and old.get("scope") == "document")

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
