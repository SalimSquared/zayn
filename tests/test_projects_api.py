"""Validation for the public Projects API route names."""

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

    create = client.post("/projects", json={"title": "Plural API Project"})
    project = create.json().get("project", {})
    project_id = project.get("project_id")
    check("create project endpoint", create.status_code == 200 and bool(project_id))

    listed = client.get("/projects")
    check("list projects endpoint", listed.status_code == 200 and len(listed.json().get("projects", [])) == 1)

    fetched = client.get(f"/projects/{project_id}")
    check("get project endpoint", fetched.status_code == 200 and fetched.json()["project"]["title"] == "Plural API Project")

    preview = client.post(
        f"/projects/{project_id}/instructions/generate",
        json={"purpose_raw": "Use sources to make careful notes.", "mode": "generated"},
    )
    check("generate instructions endpoint", preview.status_code == 200 and preview.json().get("provider") == "local_template")
    check("generated preview is not saved", client.get(f"/projects/{project_id}").json()["project"]["instructions"] == "")

    exact = "Keep answers short.\nPreserve Arabic terms."
    saved = client.put(
        f"/projects/{project_id}/instructions",
        json={"instructions": exact, "purpose_raw": "Exact purpose.", "mode": "exact"},
    )
    check("save exact instructions endpoint", saved.status_code == 200 and saved.json()["project"]["instructions"] == exact)

    finalized = client.post(f"/projects/{project_id}/finalize")
    paths = finalized.json().get("paths", {}) if finalized.status_code == 200 else {}
    check("finalize endpoint creates Project.md", finalized.status_code == 200 and Path(paths["project_note"]).exists())
    check("finalize endpoint creates Instructions.md", Path(paths["instructions"]).exists())
    check("finalize endpoint creates Sources.md", Path(paths["sources"]).exists())
    check("finalize endpoint creates Working Memory.md", Path(paths["working_memory"]).exists())

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
