"""Validation for task and action API endpoints."""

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


def main() -> int:
    from fastapi.testclient import TestClient

    from engine.api.main import app

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    client = TestClient(app)

    with mock.patch("engine.api.routes.actions._mirror_tasks", return_value=None):
        resp = client.post("/tasks", json={"title": "Read chapter", "priority": "normal"})
        check("create task returns 200", resp.status_code == 200)
        task = resp.json()["task"]
        check("task title returned", task["title"] == "Read chapter")

        resp = client.patch(f"/tasks/{task['id']}", json={"status": "completed"})
        check("complete task returns 200", resp.status_code == 200)
        check("task status completed", resp.json()["task"]["status"] == "completed")

        resp = client.post(
            "/actions/propose",
            json={
                "type": "create_task",
                "title": "Email UCL contact",
                "payload": {"title": "Email UCL contact", "document_id": "doc_1"},
                "source": {"document_id": "doc_1", "conversation_id": "conv_1"},
            },
        )
        check("propose action returns 200", resp.status_code == 200)
        action = resp.json()["action"]
        check("action is proposed", action["status"] == "proposed")

        resp = client.get("/tasks")
        before_count = len(resp.json()["tasks"])
        resp = client.post(f"/actions/{action['id']}/confirm")
        check("confirm action returns 200", resp.status_code == 200)
        check("action completed", resp.json()["action"]["status"] == "completed")
        resp = client.get("/tasks")
        check("confirm created exactly one task", len(resp.json()["tasks"]) == before_count + 1)

        resp = client.post(
            "/actions/propose",
            json={"type": "create_task", "title": "Do not create me"},
        )
        action = resp.json()["action"]
        resp = client.post(f"/actions/{action['id']}/cancel")
        check("cancel action returns 200", resp.status_code == 200)
        resp = client.post(f"/actions/{action['id']}/confirm")
        check("canceled action cannot confirm", resp.status_code == 400)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

