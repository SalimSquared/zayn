"""Validation for Mistral OCR section API confirmation behavior."""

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
            page.insert_text((72, 72), f"Page {idx + 1}. Cloud parser API test.")
        doc.save(path)
    finally:
        doc.close()


def main() -> int:
    from fastapi.testclient import TestClient

    from engine.api.main import app
    from engine.api.routes import documents as document_routes

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    with tempfile.TemporaryDirectory() as tmp:
        pdf = Path(tmp) / "large.pdf"
        _make_pdf(pdf, 80)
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
        section = body["sections"][1]

        resp = client.post(
            f"/documents/{document_id}/cloud-parse/estimate",
            json={"scope": "section", "section_id": section["section_id"]},
        )
        check("section estimate returns 200", resp.status_code == 200)
        check("section estimate uses 25 pages", resp.json()["pages"] == 25)
        check("section estimate cost is pages/1000", resp.json()["estimated_cost_usd"] == 0.025)

        resp = client.post(
            f"/documents/{document_id}/sections/{section['section_id']}/parse",
            json={"parser": "mistral_ocr"},
        )
        check("cloud parse without confirmation returns 400", resp.status_code == 400)
        detail = resp.json().get("detail", {})
        check("confirmation error includes estimated cost", detail.get("estimated_cost_usd") == 0.025)

        original_parse_pdf = document_routes.parse_pdf
        seen_crop_margins = {}

        def fake_parse_pdf(
            pdf_path: Path,
            parser: str = "pymupdf",
            page_start: int | None = None,
            page_end: int | None = None,
            crop_margins: dict | None = None,
        ) -> dict:
            page_start = page_start or 1
            if crop_margins:
                seen_crop_margins.update(crop_margins)
            return {
                "document": {
                    "source_path": str(pdf_path),
                    "title": "large",
                    "page_count": 80,
                    "parser": parser,
                    "provider": "mistral_ocr",
                    "ocr_crop_margins": crop_margins or {},
                },
                "pages": [
                    {
                        "page_number": page_start,
                        "width": 612,
                        "height": 792,
                        "blocks": [
                            {
                                "id": f"p{page_start}_b1",
                                "page_number": page_start,
                                "block_index": 1,
                                "block_type": "text",
                                "text": "Cloud OCR text.",
                                "bbox": {"x0": 0, "y0": 0, "x1": 100, "y1": 20},
                                "reading_order": 1,
                            }
                        ],
                    }
                ],
                "segments": [
                    {
                        "id": f"p{page_start}_b1_s1",
                        "page_number": page_start,
                        "block_id": f"p{page_start}_b1",
                        "segment_index": 1,
                        "original_text": "Cloud OCR text.",
                        "display_text": "Cloud OCR text.",
                        "clean_tts_text": "Cloud OCR text.",
                        "language": "unknown",
                        "is_skipped": False,
                        "skip_reason": None,
                    }
                ],
            }

        try:
            document_routes.parse_pdf = fake_parse_pdf
            resp = client.post(
                f"/documents/{document_id}/sections/{section['section_id']}/parse",
                json={
                    "parser": "mistral_ocr",
                    "confirm_cloud_cost": True,
                    "crop_margins": {"top": 8, "bottom": 10, "left": 2, "right": 3},
                },
            )
        finally:
            document_routes.parse_pdf = original_parse_pdf

        check("confirmed cloud parse returns 200", resp.status_code == 200)
        check("confirmed cloud parse saves parser", resp.json()["section"]["parser"] == "mistral_ocr")
        check("confirmed cloud parse returns segments", len(resp.json()["segments"]) == 1)
        check("confirmed cloud parse forwards crop margins", seen_crop_margins.get("bottom") == 10)
        check("section records OCR crop margins", resp.json()["section"]["ocr_crop_margins"]["top"] == 8)

        resp = client.get(f"/documents/{document_id}/preview/page/1")
        check("PDF page preview returns 200", resp.status_code == 200)
        check("PDF page preview returns png", resp.headers.get("content-type") == "image/png")

        with pdf.open("rb") as handle:
            resp = client.post(
                "/documents/import",
                files={"file": ("large-cloud.pdf", handle, "application/pdf")},
                data={"parser": "mistral_ocr"},
            )
        check("cloud OCR import registers without paid parse", resp.status_code == 200)
        cloud_body = resp.json()
        check("cloud OCR import uses 70-page sections", cloud_body["section_size_pages"] == 70)
        check("cloud OCR first section stays pending", cloud_body["sections"][0]["status"] == "pending")
        check("cloud OCR first section spans 70 pages", cloud_body["sections"][0]["page_end"] == 70)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
