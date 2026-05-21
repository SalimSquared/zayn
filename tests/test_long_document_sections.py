"""Validation for sectioned long-document import and parsing."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

try:
    import pymupdf
except ImportError:
    import fitz as pymupdf


def _make_pdf(path: Path, pages: int) -> None:
    doc = pymupdf.open()
    try:
        for idx in range(pages):
            page = doc.new_page()
            page.insert_text((72, 72), f"Page {idx + 1}. This is long document section testing.")
        doc.save(path)
    finally:
        doc.close()


def main() -> int:
    from fastapi.testclient import TestClient

    from engine.api.main import app
    from engine.document_parser.pymupdf_parser import parse_pdf_to_document_json

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    with tempfile.TemporaryDirectory() as tmp:
        pdf = Path(tmp) / "large.pdf"
        _make_pdf(pdf, 80)

        parsed_range = parse_pdf_to_document_json(pdf, page_start=26, page_end=30)
        check("page range keeps original page numbers", parsed_range["pages"][0]["page_number"] == 26)
        check("page range parses requested count", len(parsed_range["pages"]) == 5)

        client = TestClient(app)
        with pdf.open("rb") as handle:
            resp = client.post(
                "/documents/import",
                files={"file": ("large.pdf", handle, "application/pdf")},
                data={"parser": "pymupdf"},
            )
        check("large import returns 200", resp.status_code == 200)
        body = resp.json()
        document_id = body["document_id"]
        check("large document mode is set", body["import_mode"] == "large_document")
        check("sections created", body["total_sections"] == 4)
        check("first section ready", body["sections"][0]["status"] == "ready")
        check("second section pending", body["sections"][1]["status"] == "pending")

        resp = client.get(f"/documents/{document_id}/segments")
        check("active section segments return 200", resp.status_code == 200)
        check("active section metadata returned", resp.json()["section"]["page_start"] == 1)
        first_segments = resp.json()["segments"]
        check("active section has segments", len(first_segments) > 0)

        section_id = body["sections"][1]["section_id"]
        resp = client.post(f"/documents/{document_id}/sections/{section_id}/parse", json={"parser": "pymupdf"})
        check("parse second section returns 200", resp.status_code == 200)
        check("second section starts at page 26", resp.json()["section"]["page_start"] == 26)
        check("second section has readable segments", len(resp.json()["segments"]) > 0)

        segment_id = resp.json()["segments"][0]["id"]
        resp = client.post(f"/tts/segments/{document_id}/{segment_id}")
        check("tts lookup reaches sectioned segment", resp.status_code in {200, 400})
        check("tts lookup no longer says segment missing", "Segment not found" not in resp.text)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
