"""Validation for converting mocked Mistral OCR output into Zayn JSON."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name


def main() -> int:
    from engine.document_parser.providers.mistral_ocr_provider import (
        sdk_available,
        mistral_response_to_zayn_json,
    )

    response = {
        "pages": [
            {
                "index": 0,
                "markdown": (
                    "# Chapter Heading\n\n"
                    "This is an English paragraph. وهذا نص عربي.\n\n"
                    "| Term | Meaning |\n| --- | --- |\n| mechanism | how it happens |"
                ),
                "dimensions": {"width": 612, "height": 792},
            }
        ]
    }
    parsed = mistral_response_to_zayn_json(
        response,
        source_path="/tmp/book.pdf",
        title="book",
        original_page_start=26,
        original_page_end=26,
        original_page_count=260,
        model="mistral-ocr-latest",
    )

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    check("parser tagged as mistral_ocr", parsed["document"]["parser"] == "mistral_ocr")
    check("model metadata saved", parsed["document"]["model"] == "mistral-ocr-latest")
    check("original page number preserved", parsed["pages"][0]["page_number"] == 26)
    check("Arabic text preserved", any("عربي" in s["display_text"] for s in parsed["segments"]))
    check("table preserved as markdown block", any(b["block_type"] == "table" for b in parsed["pages"][0]["blocks"]))
    check("segment ids use original page number", all(s["id"].startswith("p26_") for s in parsed["segments"]))
    check("cost metadata saved", parsed["document"]["estimated_cost_usd"] == 0.001)
    check("Mistral SDK client import is available", sdk_available())

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
