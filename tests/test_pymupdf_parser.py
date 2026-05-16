"""Minimal validation for the Phase 0 PyMuPDF parser spike.

Not a full test framework — a small, dependency-free check. Run from the repo
root:

    python3.11 tests/test_pymupdf_parser.py

It parses the synthetic fixture and confirms the parse output has the expected
shape. If the fixture is missing it tells you how to generate it.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))

from engine.document_parser.pymupdf_parser import (  # noqa: E402
    parse_pdf_to_document_json,
    write_document_json,
)

FIXTURE = REPO_ROOT / "tests" / "fixtures" / "pdfs" / "simple_two_page_test.pdf"


def _has_arabic(text: str) -> bool:
    return any("؀" <= ch <= "ۿ" for ch in text)


def main() -> int:
    if not FIXTURE.exists():
        print(f"Fixture missing: {FIXTURE}")
        print("Generate it first: python3.11 tests/fixtures/make_simple_pdf.py")
        return 1

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    parsed = parse_pdf_to_document_json(FIXTURE)
    out_path = write_document_json(parsed, FIXTURE)

    check("output JSON file is created", out_path.exists())

    # The written file must be valid UTF-8 and valid JSON.
    utf8_json_ok = True
    try:
        json.loads(out_path.read_bytes().decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        utf8_json_ok = False
    check("output JSON is valid UTF-8 and parses", utf8_json_ok)

    check("page_count >= 1", parsed["document"]["page_count"] >= 1)

    block_count = sum(len(page["blocks"]) for page in parsed["pages"])
    check("at least one block exists", block_count >= 1)

    segments = parsed["segments"]
    check("at least one segment exists", len(segments) >= 1)

    arabic_preserved = any(
        _has_arabic(seg["original_text"]) for seg in segments)
    check("Arabic characters are preserved in segments", arabic_preserved)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} checks failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    print(f"Parsed JSON: {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
