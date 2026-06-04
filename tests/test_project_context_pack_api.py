"""Validation for project context packs."""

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

    project = service.create_project("Context Pack Project")
    client = TestClient(app)
    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    missing = client.get(f"/projects/{project.project_id}/context-pack")
    check("context pack initially missing", missing.status_code == 200 and missing.json()["state"] == "missing")

    rebuilt = client.post(f"/projects/{project.project_id}/context-pack/rebuild")
    body = rebuilt.json() if rebuilt.status_code == 200 else {}
    check("context pack rebuild returns current", rebuilt.status_code == 200 and body.get("state") == "current")
    check("context pack contains project title", body.get("context_pack", {}).get("title") == "Context Pack Project")

    fetched = client.get(f"/projects/{project.project_id}/context-pack")
    check("context pack fetch returns current", fetched.status_code == 200 and fetched.json()["state"] == "current")

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
