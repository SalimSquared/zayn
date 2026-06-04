"""Validation for lightweight project research tools."""

from __future__ import annotations

import copy
import json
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
    from engine.db.repository import upsert_document
    from engine.db.schema import init_db
    from engine.projects import service
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file

    vault = Path(tmp_ctx.name) / "Vault"
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = True
    settings["exports"]["obsidian_vault_path"] = str(vault)
    save_settings_file(settings)
    init_db()

    extracted = Path(tmp_ctx.name) / "source.json"
    extracted.write_text(json.dumps({
        "segments": [
            {"id": "seg_1", "page_number": 1, "original_text": "Fiqh appears as legal reasoning with political consequences.", "is_skipped": False},
        ]
    }), encoding="utf-8")
    upsert_document({
        "document_id": "doc_tools",
        "original_filename": "Fiqh Source.pdf",
        "stored_pdf_path": str(Path(tmp_ctx.name) / "fiqh.pdf"),
        "extracted_json_path": str(extracted),
        "parser": "pymupdf",
        "page_count": 1,
        "block_count": 1,
        "segment_count": 1,
    })
    (vault / "02 Knowledge" / "Terms").mkdir(parents=True)
    (vault / "02 Knowledge" / "Terms" / "Fiqh.md").write_text("# Fiqh\n\nIslamic legal reasoning.", encoding="utf-8")
    project = service.create_project("Tools Project")
    project = service.link_document(project.project_id, "doc_tools")

    client = TestClient(app)
    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    summary = client.post(f"/projects/{project.project_id}/tools/summarize-state", json={})
    check("summarize state endpoint", summary.status_code == 200 and "Project State" in summary.json().get("markdown", ""))

    trace = client.post(f"/projects/{project.project_id}/tools/trace-term", json={"term": "Fiqh"})
    markdown = trace.json().get("markdown", "") if trace.status_code == 200 else ""
    check("trace term endpoint", trace.status_code == 200 and "Trace Term - Fiqh" in markdown)
    check("trace includes project segment", "legal reasoning" in markdown)
    check("trace includes knowledge note", "Fiqh.md" in markdown)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
