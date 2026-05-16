"""Validation for the PDF extraction audit tool (engine/document_parser/audit.py).

Runs the audit on the synthetic fixture and checks the generated reports.
Run from the repo root:

    python3.11 tests/test_document_audit.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))

from engine.document_parser.audit import main  # noqa: E402

FIXTURE = REPO_ROOT / "tests" / "fixtures" / "pdfs" / "simple_two_page_test.pdf"
AUDIT_DIR = REPO_ROOT / "data" / "documents" / "audits"


def _has_arabic(text: str) -> bool:
    return any("؀" <= ch <= "ۿ" for ch in text)


def main_test() -> int:
    if not FIXTURE.exists():
        print(f"Fixture missing: {FIXTURE}")
        print("Generate it: python3.11 tests/fixtures/make_simple_pdf.py")
        return 1

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    md_path = AUDIT_DIR / "simple_two_page_test__audit.md"
    json_path = AUDIT_DIR / "simple_two_page_test__audit.json"
    for stale in (md_path, json_path):
        if stale.exists():
            stale.unlink()

    exit_code = main([
        str(FIXTURE), "--top", "10", "--bottom", "8",
        "--apply-default-filters",
    ])
    check("audit command exits 0", exit_code == 0)
    check("Markdown report created", md_path.exists())
    check("JSON report created", json_path.exists())

    if not json_path.exists():
        print("VALIDATION FAILED — no JSON report to inspect.")
        return 1

    report = json.loads(json_path.read_text(encoding="utf-8"))
    check("page count is correct (2)",
          report["stats"]["page_count"] == 2)
    check("segment count is greater than zero",
          report["stats"]["segment_count"] > 0)
    check("per-page rows are present",
          len(report["pages"]) == 2)
    check("repeated header/footer candidates detected",
          len(report["repeated_headers_footers"]) >= 1)
    check("margin simulation ran and skipped segments",
          report["margin_simulation"] is not None
          and report["margin_simulation"]["skipped_segment_count"] >= 2)
    check("a recommendation is produced",
          bool(report["recommendation"]["verdict"]))
    check("Arabic characters preserved in segment previews",
          any(_has_arabic(s["text"]) for s in report["sample_segments"]))

    md_text = md_path.read_text(encoding="utf-8")
    check("Markdown report has a Recommendation section",
          "## Recommendation" in md_text)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main_test())
