"""Validation for lazy Obsidian mirroring of project conversations."""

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
    settings["exports"]["mirror_conversations"] = True
    save_settings_file(settings)
    project = service.create_project("Mirrored Project Chat")
    project_root = vault / project.vault_path

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    check("conversation folder absent before chat", not (project_root / "Conversations").exists())
    client = TestClient(app)
    create = client.post(f"/projects/{project.project_id}/conversations", json={"title": "Mirror thread"})
    conv_id = create.json()["conversation"]["id"]
    check("folder still lazy after empty conversation", not (project_root / "Conversations").exists())

    with mock.patch("engine.projects.chat_service.get_assistant_status", return_value={
        "configured": True,
        "provider": "test",
        "model": "test-model",
        "reason": "",
    }), mock.patch("engine.projects.chat_service.generate_chat_response", return_value="Project answer."):
        resp = client.post(
            f"/projects/{project.project_id}/conversations/{conv_id}/messages",
            json={"question": "What is this project about?", "mode": "ask"},
        )
    check("project chat returns 200", resp.status_code == 200)
    conv_dir = project_root / "Conversations"
    files = list(conv_dir.glob("*.md")) if conv_dir.exists() else []
    check("project conversations mirror to project folder", len(files) == 1)
    text = files[0].read_text(encoding="utf-8") if files else ""
    check("conversation note links back to project", "Project: [[Project]]" in text)
    check("conversation note includes answer", "Project answer." in text)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
