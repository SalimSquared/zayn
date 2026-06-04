"""Validation for project synthesis preview/apply."""

from __future__ import annotations

import copy
import os
import sys
import tempfile
from pathlib import Path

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

    project = service.create_project("Synthesis Project")
    client = TestClient(app)
    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    preview = client.post(
        f"/projects/{project.project_id}/tools/create-synthesis-preview",
        json={"user_goal": "Explain legal authority and political legitimacy."},
    )
    body = preview.json() if preview.status_code == 200 else {}
    check("synthesis preview endpoint", preview.status_code == 200 and "destination_path" in body)
    check("synthesis destination is project Syntheses", "/Syntheses/" in body.get("destination_path", ""))

    apply = client.post(
        f"/projects/{project.project_id}/tools/create-synthesis-apply",
        json={
            "title": body.get("title", "Synthesis"),
            "destination_path": body.get("destination_path"),
            "markdown": body.get("markdown"),
        },
    )
    check("synthesis apply endpoint", apply.status_code == 200)
    check("synthesis file created", (vault / body.get("destination_path", "")).exists())

    second = client.post(
        f"/projects/{project.project_id}/tools/create-synthesis-apply",
        json={
            "title": body.get("title", "Synthesis"),
            "destination_path": body.get("destination_path"),
            "markdown": body.get("markdown"),
        },
    )
    check("synthesis apply idempotent", second.status_code == 200 and second.json().get("already_exists") is True)

    project_md = (vault / project.project_note_path).read_text(encoding="utf-8")
    check("Project.md syntheses updated", "[[" in project_md and "Synthesis" in project_md)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
