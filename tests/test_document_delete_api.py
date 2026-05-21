"""Validation for removing imported documents from the local library."""

from __future__ import annotations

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

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    client = TestClient(app)
    with FIXTURE.open("rb") as handle:
        resp = client.post(
            "/documents/import",
            files={"file": (FIXTURE.name, handle, "application/pdf")},
        )
    check("import returns 200", resp.status_code == 200)
    body = resp.json() if resp.status_code == 200 else {}
    document_id = body.get("document_id", "")
    stored_pdf = REPO_ROOT / body.get("stored_pdf_path", "missing")
    extracted_json = REPO_ROOT / body.get("extracted_json_path", "missing")
    check("document id returned", bool(document_id))
    check("stored PDF exists before delete", stored_pdf.exists())
    check("extracted JSON exists before delete", extracted_json.exists())

    resp = client.delete(f"/documents/{document_id}")
    check("delete returns 200", resp.status_code == 200)
    check("delete reports deleted", resp.json().get("deleted") is True)
    check("stored PDF removed", not stored_pdf.exists())
    check("extracted JSON removed", not extracted_json.exists())

    resp = client.get("/documents")
    docs = resp.json() if resp.status_code == 200 else []
    check("document removed from library", all(d.get("document_id") != document_id for d in docs))

    resp = client.get(f"/documents/{document_id}/segments")
    check("deleted document segments return 404", resp.status_code == 404)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
