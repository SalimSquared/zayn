"""Validation for linking imported documents to projects."""

from __future__ import annotations

import copy
import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
FIXTURE = REPO_ROOT / "tests" / "fixtures" / "pdfs" / "simple_two_page_test.pdf"


def main() -> int:
    if not FIXTURE.exists():
        print(f"Fixture missing: {FIXTURE}")
        return 1

    tmp_ctx = tempfile.TemporaryDirectory()
    os.environ["ZAYN_DATA_DIR"] = tmp_ctx.name

    from fastapi.testclient import TestClient
    from engine.api.main import app
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file

    vault = Path(tmp_ctx.name) / "Vault"
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = True
    settings["exports"]["obsidian_vault_path"] = str(vault)
    save_settings_file(settings)

    client = TestClient(app)
    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    project_id = client.post("/projects", json={"title": "Linked Sources"}).json()["project"]["project_id"]
    with FIXTURE.open("rb") as handle:
        resp = client.post(
            "/documents/import",
            data={"parser": "pymupdf", "project_id": project_id},
            files={"file": (FIXTURE.name, handle, "application/pdf")},
        )
    body = resp.json() if resp.status_code == 200 else {}
    document_id = body.get("document_id", "")
    check("document import with project returns 200", resp.status_code == 200)
    check("document id returned", bool(document_id))

    project = client.get(f"/projects/{project_id}").json()["project"]
    check("project source id linked", document_id in project.get("source_ids", []))
    check("project intake summary created", any(item.get("document_id") == document_id for item in project.get("source_summaries", [])))

    source_pack = vault / "01 Sources"
    project_sources = vault / project["sources_index_path"]
    first_summary = project.get("source_summaries", [{}])[0]
    check("canonical source pack remains under 01 Sources", source_pack.exists() and any(source_pack.iterdir()))
    check("project sources index updated", project_sources.exists() and document_id in project_sources.read_text(encoding="utf-8"))
    check("project-local source pack created", bool(first_summary.get("project_source_path")) and (vault / first_summary["project_source_path"]).exists())
    project_pdf = (vault / first_summary["project_source_path"]).parent / "PDF" / f"{Path(first_summary['project_source_path']).stem}.pdf"
    check("project-local PDF copy created", project_pdf.exists())

    resp = client.delete(f"/documents/{document_id}")
    check("delete linked document returns 200", resp.status_code == 200)
    project = client.get(f"/projects/{project_id}").json()["project"]
    check("deleted document unlinked from project", document_id not in project.get("source_ids", []))

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
