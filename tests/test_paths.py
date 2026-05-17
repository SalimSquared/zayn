"""Validation for canonical Zayn data-directory resolution.

Run from the repo root:

    python3.11 tests/test_paths.py
"""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))


def main() -> int:
    from engine.paths import get_zayn_data_dir

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    original_env = os.environ.get("ZAYN_DATA_DIR")
    try:
        os.environ.pop("ZAYN_DATA_DIR", None)
        expected = (
            Path.home()
            / "Library"
            / "Application Support"
            / "com.zayn"
            / "data"
        )
        default_dir = get_zayn_data_dir()
        check("default data dir is macOS App Support",
              default_dir == expected)
        check("default data dir exists", default_dir.is_dir())
        check("default data dir is not target/debug",
              "target/debug" not in str(default_dir))

        with tempfile.TemporaryDirectory() as tmp:
            override = Path(tmp) / "custom-zayn-data"
            os.environ["ZAYN_DATA_DIR"] = str(override)
            check("ZAYN_DATA_DIR override is honored",
                  get_zayn_data_dir() == override.resolve())
            check("override data dir exists", override.is_dir())
    finally:
        if original_env is None:
            os.environ.pop("ZAYN_DATA_DIR", None)
        else:
            os.environ["ZAYN_DATA_DIR"] = original_env

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} checks failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
