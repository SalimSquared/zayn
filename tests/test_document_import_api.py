"""Minimal in-process validation for the document import API.

Run from the repo root:

    python3.11 tests/test_document_import_api.py

Uses FastAPI's TestClient — no running server needed. It exercises the real
endpoints against the synthetic fixture PDF and checks the documented behavior.
Generated files land under data/documents/ (git-ignored runtime state).
"""

from __future__ import annotations

import sys
import os
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))

FIXTURE = REPO_ROOT / "tests" / "fixtures" / "pdfs" / "simple_two_page_test.pdf"


def _has_arabic(text: str) -> bool:
    return any("؀" <= ch <= "ۿ" for ch in text)


def main() -> int:
    if not FIXTURE.exists():
        print(f"Fixture missing: {FIXTURE}")
        print("Generate it first: python3.11 tests/fixtures/make_simple_pdf.py")
        return 1

    try:
        from fastapi.testclient import TestClient
    except Exception as exc:  # noqa: BLE001
        print(f"Cannot import FastAPI TestClient: {exc}")
        print("Install the test dependency: pip3.11 install httpx")
        return 1

    tmp_ctx = tempfile.TemporaryDirectory()
    os.environ["ZAYN_DATA_DIR"] = tmp_ctx.name

    from engine.api.main import app

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    client = TestClient(app)
    pdf_bytes = FIXTURE.read_bytes()

    # --- POST /documents/import ---
    resp = client.post(
        "/documents/import",
        files={"file": (FIXTURE.name, pdf_bytes, "application/pdf")})
    check("POST /documents/import returns 200", resp.status_code == 200)
    body = resp.json() if resp.status_code == 200 else {}
    check("import status is 'ok'", body.get("status") == "ok")

    document_id = body.get("document_id", "")
    check("import returns a document_id", bool(document_id))
    check("page_count is 2", body.get("page_count") == 2)
    check("block_count >= 1", (body.get("block_count") or 0) >= 1)
    check("segment_count >= 1", (body.get("segment_count") or 0) >= 1)
    check("parser is 'pymupdf'", body.get("parser") == "pymupdf")

    stored_pdf = REPO_ROOT / body.get("stored_pdf_path", "missing")
    extracted_json = REPO_ROOT / body.get("extracted_json_path", "missing")
    check("original PDF saved locally", stored_pdf.exists())
    check("extracted JSON saved locally", extracted_json.exists())
    check("document storage used test data dir",
          str(stored_pdf.resolve()).startswith(str(Path(tmp_ctx.name).resolve()))
          and str(extracted_json.resolve()).startswith(
              str(Path(tmp_ctx.name).resolve())))

    # --- GET /documents ---
    resp = client.get("/documents")
    check("GET /documents returns 200", resp.status_code == 200)
    docs = resp.json() if resp.status_code == 200 else []
    check("imported document appears in /documents list",
          any(d.get("document_id") == document_id for d in docs))

    # --- GET /documents/{id}/segments ---
    resp = client.get(f"/documents/{document_id}/segments")
    check("GET segments returns 200", resp.status_code == 200)
    seg_body = resp.json() if resp.status_code == 200 else {}
    segments = seg_body.get("segments", [])
    check("segments are returned", len(segments) >= 1)
    check("Arabic text preserved in segment response",
          any(_has_arabic(s.get("original_text", "")) for s in segments))

    # --- error handling ---
    resp = client.post(
        "/documents/import",
        files={"file": ("notes.txt", b"not a pdf", "text/plain")})
    check("non-PDF upload returns 400", resp.status_code == 400)

    resp = client.get("/documents/doc_does_not_exist/segments")
    check("unknown document returns 404", resp.status_code == 404)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} checks failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    print(f"Imported document_id: {document_id}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
