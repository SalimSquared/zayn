"""Validation for project active question and source roles."""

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
    from engine.projects import service, store
    from engine.projects.models import ProjectSourceSummary
    from engine.projects.obsidian_project_writer import project_source_note_relative
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file

    vault = Path(tmp_ctx.name) / "Vault"
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = True
    settings["exports"]["obsidian_vault_path"] = str(vault)
    save_settings_file(settings)

    project = service.create_project("Question Project")
    summary = ProjectSourceSummary(
        document_id="doc_role",
        title="Role Source",
        original_filename="Role Source.pdf",
        file_type="pdf",
        source_type="pdf",
        source_role="core",
        created_at=store.utc_now_iso(),
        updated_at=store.utc_now_iso(),
    )
    summary.project_source_path = project_source_note_relative(project, summary)
    project = store.add_source(project, summary)
    from engine.projects.obsidian_project_writer import ensure_project_workspace

    ensure_project_workspace(project)
    client = TestClient(app)
    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    question = client.patch(
        f"/projects/{project.project_id}/active-question",
        json={"active_question": "How does legal authority become political danger?"},
    )
    check("active question endpoint", question.status_code == 200 and question.json()["project"]["active_question"])
    project_note = (vault / project.project_note_path).read_text(encoding="utf-8")
    check("Project.md active question synced", "political danger" in project_note)

    role = client.patch(
        f"/projects/{project.project_id}/sources/doc_role/role",
        json={"source_role": "counterargument"},
    )
    check("source role endpoint", role.status_code == 200 and role.json()["project"]["source_summaries"][0]["source_role"] == "counterargument")
    sources = (vault / project.sources_index_path).read_text(encoding="utf-8")
    check("Sources.md role synced", "Role: counterargument" in sources)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
