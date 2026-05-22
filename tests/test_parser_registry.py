"""Validation for the multi-parser registry and parser selection.

Covers the parser registry, the PyMuPDF backend through it, invalid-parser
errors, and graceful handling when Docling is unavailable. No heavy model
downloads. Run from the repo root:

    python3.11 tests/test_parser_registry.py
"""

from __future__ import annotations

import sys
import os
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.document_parser import docling_parser  # noqa: E402
from engine.document_parser.base import (  # noqa: E402
    ParserError,
    ParserUnavailableError,
    VALID_PARSERS,
)
from engine.document_parser.parser_registry import parse_pdf, parser_status

FIXTURE = REPO_ROOT / "tests" / "fixtures" / "pdfs" / "simple_two_page_test.pdf"


def main() -> int:
    if not FIXTURE.exists():
        print(f"Fixture missing: {FIXTURE}")
        print("Generate it: python3.11 tests/fixtures/make_simple_pdf.py")
        return 1

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    check("VALID_PARSERS includes local and cloud parsers",
          set(VALID_PARSERS) == {"pymupdf", "docling", "mistral_ocr", "auto"})

    # --- PyMuPDF through the registry ---
    pymupdf_doc = parse_pdf(FIXTURE, parser="pymupdf")
    check("registry pymupdf parse returns 2 pages",
          pymupdf_doc["document"]["page_count"] == 2)
    check("registry pymupdf parse returns segments",
          len(pymupdf_doc["segments"]) > 0)
    check("registry pymupdf parse tags document.parser",
          pymupdf_doc["document"]["parser"] == "pymupdf")

    # --- auto routing ---
    auto_doc = parse_pdf(FIXTURE, parser="auto")
    check("registry auto parse returns a document",
          auto_doc["document"]["page_count"] == 2 and len(auto_doc["segments"]) > 0)

    # --- invalid parser ---
    invalid_ok = False
    try:
        parse_pdf(FIXTURE, parser="not-a-parser")
    except ParserError as exc:
        invalid_ok = "not-a-parser" in str(exc)
    check("invalid parser raises ParserError with a clear message", invalid_ok)

    # --- parser status ---
    status = parser_status()
    check("parser_status reports pymupdf available",
          status.get("pymupdf") is True and status.get("auto") is True)

    # --- Docling: works, or gracefully reports unavailable ---
    available = docling_parser.is_docling_available()
    check("is_docling_available() returns a bool", isinstance(available, bool))
    if available:
        docling_doc = parse_pdf(FIXTURE, parser="docling")
        check("Docling parse returns segments",
              len(docling_doc["segments"]) > 0)
        check("Docling parse tags document.parser=docling",
              docling_doc["document"]["parser"] == "docling")
        docling_range = parse_pdf(FIXTURE, parser="docling", page_start=2, page_end=2)
        check("Docling page range preserves original page number",
              [p.get("page_number") for p in docling_range.get("pages", [])] == [2])
    else:
        check("unavailable_reason() explains why Docling is off",
              bool(docling_parser.unavailable_reason()))
        raised = False
        try:
            parse_pdf(FIXTURE, parser="docling")
        except ParserUnavailableError:
            raised = True
        check("parse_pdf(docling) raises ParserUnavailableError when off",
              raised)

    # --- API parser selection ---
    try:
        from fastapi.testclient import TestClient

        from engine.api.main import app

        client = TestClient(app)
        pdf_bytes = FIXTURE.read_bytes()
        resp = client.post(
            "/documents/import",
            files={"file": (FIXTURE.name, pdf_bytes, "application/pdf")},
            data={"parser": "totally-wrong"})
        check("API import with invalid parser returns 400",
              resp.status_code == 400)
        resp = client.post(
            "/documents/import",
            files={"file": (FIXTURE.name, pdf_bytes, "application/pdf")},
            data={"parser": "pymupdf"})
        check("API import with parser=pymupdf returns 200",
              resp.status_code == 200)
        check("API import response reports the parser used",
              resp.status_code == 200
              and resp.json().get("parser") == "pymupdf")
    except Exception as exc:  # noqa: BLE001
        check(f"API parser-selection checks ran ({exc})", False)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    print(f"Docling available here: {available}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
