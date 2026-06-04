"""Validation for project chat API."""

from __future__ import annotations

import copy
import os
import sys
import tempfile
from pathlib import Path
from unittest import mock

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))


def main() -> int:
    tmp_ctx = tempfile.TemporaryDirectory()
    os.environ["ZAYN_DATA_DIR"] = tmp_ctx.name

    from fastapi.testclient import TestClient
    from engine.api.main import app
    from engine.projects import service
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file

    vault = Path(tmp_ctx.name) / "Vault"
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = True
    settings["exports"]["obsidian_vault_path"] = str(vault)
    save_settings_file(settings)
    project = service.create_project("Project Chat API")
    project = service.save_instructions(
        project.project_id,
        instructions="# Instructions\n\nUse project sources.",
        purpose_raw="Test project chat.",
        mode="generated",
    )
    client = TestClient(app)
    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    create = client.post(f"/projects/{project.project_id}/conversations", json={"title": "Project thread"})
    conv_id = create.json().get("conversation", {}).get("id")
    check("project conversation create returns 200", create.status_code == 200 and bool(conv_id))

    with mock.patch("engine.projects.chat_service.get_assistant_status", return_value={
        "configured": True,
        "provider": "test",
        "model": "test-model",
        "reason": "",
    }), mock.patch("engine.projects.chat_service.generate_chat_response", return_value="This project is about its saved purpose and sources."):
        resp = client.post(
            f"/projects/{project.project_id}/conversations/{conv_id}/messages",
            json={"question": "What is this project about so far?", "mode": "ask"},
        )
    body = resp.json() if resp.status_code == 200 else {}
    check("assistant request with project_id accepted", resp.status_code == 200)
    check("project response has scope", body.get("scope") == "project")
    check("metadata includes project context trace", body.get("context_trace", {}).get("project_instructions_used") is True)
    check("messages returned", len(body.get("messages", [])) == 2)

    missing = client.post("/projects/no_such_project/ask", json={"question": "Hello", "mode": "ask"})
    check("missing project_id returns clean error for project scope", missing.status_code in {400, 404})

    # Document chat route is still present and reaches the document lookup when
    # the assistant is configured.
    with mock.patch("engine.api.routes.assistant.get_assistant_status", return_value={
        "configured": True,
        "provider": "test",
        "model": "test-model",
        "reason": "",
    }):
        doc_resp = client.post("/documents/no_such_doc/ask", json={"question": "Hello", "mode": "ask"})
    check("document chat route still works independently", doc_resp.status_code == 404)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
