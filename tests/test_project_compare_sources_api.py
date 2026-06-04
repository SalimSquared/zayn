"""Validation for Compare Sources and Find Tensions project tools."""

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

    for doc_id, filename, text in [
        ("doc_a", "Source A.pdf", "Fiqh appears as legal authority with political implications."),
        ("doc_b", "Source B.pdf", "Bay'a and public authority create a different political problem."),
    ]:
        extracted = Path(tmp_ctx.name) / f"{doc_id}.json"
        extracted.write_text(json.dumps({"segments": [{"id": f"seg_{doc_id}", "page_number": 1, "original_text": text, "is_skipped": False}]}), encoding="utf-8")
        upsert_document({
            "document_id": doc_id,
            "original_filename": filename,
            "stored_pdf_path": str(Path(tmp_ctx.name) / filename),
            "extracted_json_path": str(extracted),
            "parser": "pymupdf",
            "page_count": 1,
            "block_count": 1,
            "segment_count": 1,
        })

    project = service.create_project("Compare Project")
    project = service.link_document(project.project_id, "doc_a")
    project = service.link_document(project.project_id, "doc_b")

    client = TestClient(app)
    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    compare = client.post(f"/projects/{project.project_id}/tools/compare-sources", json={"question": "political authority"})
    compare_md = compare.json().get("markdown", "") if compare.status_code == 200 else ""
    check("compare sources endpoint", compare.status_code == 200 and "Compare Sources" in compare_md)
    check("compare includes both sources", "Source A" in compare_md and "Source B" in compare_md)

    tensions = client.post(f"/projects/{project.project_id}/tools/find-tensions", json={"question": "political authority"})
    tensions_md = tensions.json().get("markdown", "") if tensions.status_code == 200 else ""
    check("find tensions endpoint", tensions.status_code == 200 and "Possible Tensions" in tensions_md)
    check("tensions is cautious", "does not assert contradictions" in tensions_md)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
