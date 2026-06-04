"""Validation for Zayn Projects API."""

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
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file

    vault = Path(tmp_ctx.name) / "Vault"
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = True
    settings["exports"]["obsidian_vault_path"] = str(vault)
    settings["llm"]["api_key"] = ""
    settings["llm"]["model"] = ""
    save_settings_file(settings)

    client = TestClient(app)
    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    resp = client.post("/projects", json={"title": "Project API Test"})
    body = resp.json() if resp.status_code == 200 else {}
    project = body.get("project", {})
    project_id = project.get("project_id", "")
    check("create project returns 200", resp.status_code == 200)
    check("project id returned", bool(project_id))
    check("project workspace path returned", project.get("vault_path", "").startswith("03 Projects/"))

    resp = client.post(
        f"/projects/{project_id}/instructions/generate",
        json={"purpose_raw": "Organize notes about one source.", "mode": "generated"},
    )
    preview = resp.json() if resp.status_code == 200 else {}
    check("generate instructions returns 200", resp.status_code == 200)
    check("preview not saved yet", client.get(f"/projects/{project_id}").json()["project"]["instructions"] == "")
    check("fallback preview returned", preview.get("provider") == "local_template")

    resp = client.put(
        f"/projects/{project_id}/instructions",
        json={
            "instructions": "Use these exact instructions.",
            "purpose_raw": "Exact mode test.",
            "mode": "exact",
        },
    )
    saved = resp.json() if resp.status_code == 200 else {}
    check("save instructions returns 200", resp.status_code == 200)
    check("exact instructions preserved", saved.get("project", {}).get("instructions") == "Use these exact instructions.")

    resp = client.post(f"/projects/{project_id}/finalize")
    finalized = resp.json() if resp.status_code == 200 else {}
    check("finalize returns 200", resp.status_code == 200)
    check("finalize returns paths", isinstance(finalized.get("paths"), dict))

    resp = client.post(f"/projects/{project_id}/intake")
    check("project intake returns 200", resp.status_code == 200)

    resp = client.post("/projects/intake")
    check("global intake returns 200", resp.status_code == 200)

    resp = client.get("/projects")
    projects = (resp.json() if resp.status_code == 200 else {}).get("projects", [])
    check("project list includes project", any(item.get("project_id") == project_id for item in projects))

    resp = client.patch(f"/projects/{project_id}/archive")
    check("archive returns 200", resp.status_code == 200)
    resp = client.get("/projects")
    active = (resp.json() if resp.status_code == 200 else {}).get("projects", [])
    check("archived hidden", all(item.get("project_id") != project_id for item in active))

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
