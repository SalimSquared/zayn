"""Validation for Zayn voice-profile initialization/status.

Run from the repo root:

    python3.11 tests/test_voice_profile.py
"""

from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))


def main() -> int:
    from engine.tts import voice_profile

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    original_data_dir = voice_profile.DATA_DIR
    try:
        with tempfile.TemporaryDirectory() as tmp:
            voice_profile.DATA_DIR = Path(tmp)

            profile = voice_profile.ensure_zayn_profile()
            profile_path = voice_profile.runtime_profile_path()
            status = voice_profile.zayn_profile_status()

            check("profile.json is created in runtime data dir",
                  profile_path.is_file())
            check("profile id is zayn", profile.get("id") == "zayn")
            check("profile JSON is valid",
                  json.loads(profile_path.read_text(encoding="utf-8")).get("id")
                  == "zayn")
            check("status reports profile exists",
                  status["profile_json_exists"] is True)
            check("status includes expected English reference path",
                  status["expected_english_reference"].endswith(
                      "zayn_en_reference.wav"))
            check("status includes expected Arabic reference path",
                  status["expected_arabic_reference"].endswith(
                      "zayn_ar_reference.wav"))
    finally:
        voice_profile.DATA_DIR = original_data_dir

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} checks failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
