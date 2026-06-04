"""Validation for Obsidian task mirroring."""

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

from engine.storage import obsidian_workspace  # noqa: E402


def _settings(vault: Path, enabled: bool = True, mirror_tasks: bool = False) -> dict:
    return {
        "exports": {
            "write_to_obsidian": enabled,
            "obsidian_vault_path": str(vault),
            "mirror_tasks": mirror_tasks,
        }
    }


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    with tempfile.TemporaryDirectory() as tmp:
        vault = Path(tmp) / "Zayn Vault"
        document = {"document_id": "doc_1", "original_filename": "Tasks Doc.pdf"}
        tasks = [
            {
                "id": "task_1",
                "title": "Email professor",
                "description": "Follow up on placement.",
                "kind": "follow_up",
                "status": "open",
                "priority": "normal",
                "document_id": "doc_1",
                "conversation_id": "conv_1",
                "created_at": "2026-05-20T00:00:00+00:00",
                "updated_at": "2026-05-20T00:00:00+00:00",
            }
        ]
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, enabled=True),
        ):
            global_path = obsidian_workspace.mirror_global_tasks(tasks)
            doc_path = obsidian_workspace.mirror_document_tasks(document, tasks)
        check("task mirroring is off by default", global_path is None and doc_path is None)

        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, enabled=True, mirror_tasks=True),
        ):
            global_path = obsidian_workspace.mirror_global_tasks(tasks)
            doc_path = obsidian_workspace.mirror_document_tasks(document, tasks)
        check("global tasks markdown written", Path(global_path).exists())
        check("global tasks use assistant internal folder",
              Path(global_path).parent == vault / "Assistant" / "Internal")
        check("document tasks markdown written", Path(doc_path).exists())
        content = Path(doc_path).read_text(encoding="utf-8")
        check("task appears as checkbox", "- [ ] Email professor" in content)
        check("task metadata included", "Priority: normal" in content)

        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, enabled=False),
        ):
            skipped = obsidian_workspace.mirror_global_tasks(tasks)
        check("disabled Obsidian write returns None", skipped is None)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
