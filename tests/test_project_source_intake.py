"""Validation for project source intake summaries and source-pack paths."""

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

    project_id = client.post("/projects", json={"title": "Intake Project"}).json()["project"]["project_id"]
    with FIXTURE.open("rb") as handle:
        resp = client.post(
            "/documents/import",
            data={"parser": "pymupdf", "project_id": project_id},
            files={"file": ("Clean Source Title.pdf", handle, "application/pdf")},
        )
    check("import source for intake returns 200", resp.status_code == 200)
    project = client.get(f"/projects/{project_id}").json()["project"]
    summary = project["source_intake_summaries"][0]
    check("intake has title", summary["title"] == "Clean Source Title")
    check("intake has original filename", summary["original_filename"] == "Clean Source Title.pdf")
    check("intake has source type", summary["source_type"] == "pdf")
    check("intake has file type", summary["file_type"] == "pdf")
    check("intake has page count", summary["page_count"] == 2)
    check("intake has linked document id", summary["document_id"] == resp.json()["document_id"])
    check("intake has canonical source note path", summary["source_note_path"].startswith("01 Sources/"))
    check("project-owned source pack path is correct", summary["project_source_path"].startswith(project["vault_path"] + "/Sources/Clean Source Title/"))
    check("source folder title has no pdf extension", ".pdf" not in Path(summary["project_source_path"]).parent.name.lower())

    sources_md = vault / project["sources_index_path"]
    text = sources_md.read_text(encoding="utf-8")
    check("sources index updated", "Clean Source Title" in text and summary["document_id"] in text)
    check("only actual PDF file keeps pdf extension", (vault / summary["project_source_path"]).parent.joinpath("PDF", "Clean Source Title.pdf").exists())

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
