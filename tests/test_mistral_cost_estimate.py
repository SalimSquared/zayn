"""Validation for Mistral OCR cost estimates."""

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
    from engine.document_parser.providers.mistral_ocr_provider import estimate_cost_usd

    checks = [
        ("zero pages costs zero", estimate_cost_usd(0) == 0),
        ("one page is one tenth of a cent", estimate_cost_usd(1) == 0.001),
        ("25 pages costs 0.025", estimate_cost_usd(25) == 0.025),
        ("1000 pages costs 1 dollar", estimate_cost_usd(1000) == 1.0),
    ]
    for name, ok in checks:
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")
    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
