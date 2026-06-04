"""Validation for Project Map preview/apply."""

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
    from engine.projects import memory_store, service
    from engine.projects.models import ProjectMemoryProposalItem
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file

    vault = Path(tmp_ctx.name) / "Vault"
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = True
    settings["exports"]["obsidian_vault_path"] = str(vault)
    save_settings_file(settings)

    project = service.create_project("Map Project")
    project = service.update_active_question(project.project_id, "What is the central pattern?") or project
    memory_store.create_memory_object(
        project.project_id,
        ProjectMemoryProposalItem(
            type="claim",
            content="Legal rulings can become judgments on political legitimacy.",
            reason="test",
        ),
        source="manual",
    )

    client = TestClient(app)
    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    preview = client.post(f"/projects/{project.project_id}/map/preview", json={"focus": ""})
    markdown = preview.json().get("markdown", "") if preview.status_code == 200 else ""
    check("map preview endpoint", preview.status_code == 200 and "Project Map - Map Project" in markdown)
    check("map includes accepted memory", "political legitimacy" in markdown)

    applied = client.post(f"/projects/{project.project_id}/map/apply", json={"markdown": markdown})
    check("map apply endpoint", applied.status_code == 200 and (vault / project.project_map_path).exists())
    project_note = (vault / project.project_note_path).read_text(encoding="utf-8")
    check("Project.md links map", "[[Project Map]]" in project_note)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
