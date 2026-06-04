"""Validation for local-first task API behavior."""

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


def _settings(vault: Path) -> dict:
    return {
        "exports": {
            "write_to_obsidian": True,
            "obsidian_vault_path": str(vault),
            "mirror_tasks": True,
        }
    }


def main() -> int:
    from fastapi.testclient import TestClient

    from engine.api.main import app

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    client = TestClient(app)

    with tempfile.TemporaryDirectory() as tmp:
        vault = Path(tmp) / "Zayn Vault"
        vault.mkdir()
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault),
        ):
            created = client.post(
                "/tasks",
                json={
                    "title": "Plan local task API",
                    "priority": "high",
                    "tags": ["test"],
                    "mirror_to_obsidian": False,
                },
            )
            check("create task returns 200", created.status_code == 200)
            task = created.json()["task"]
            check("task is open", task["status"] == "open")
            check("task did not mirror by default", not (vault / "Assistant" / "Internal" / "Tasks.md").exists())

            summary = client.get("/tasks/summary")
            check("summary returns 200", summary.status_code == 200)
            check("summary counts open task", summary.json()["summary"]["open"] == 1)

            completed = client.post(f"/tasks/{task['id']}/complete")
            check("complete returns 200", completed.status_code == 200)
            check("complete sets status", completed.json()["task"]["status"] == "completed")

            reopened = client.post(f"/tasks/{task['id']}/reopen")
            check("reopen returns 200", reopened.status_code == 200)
            check("reopen sets status", reopened.json()["task"]["status"] == "open")

            client.post(f"/tasks/{task['id']}/complete")
            cleared = client.post("/tasks/clear-completed")
            check("clear completed returns 200", cleared.status_code == 200)
            check("clear completed archives one task", cleared.json()["archived_count"] == 1)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED - {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED - all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
