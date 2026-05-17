"""Validation for Zayn voice-profile initialization/status.

Run from the repo root:

    python3.11 tests/test_voice_profile.py
"""

from __future__ import annotations

import json
import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))


def main() -> int:
    from engine.paths import get_zayn_data_dir
    from engine.tts import voice_profile

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    original_env = os.environ.get("ZAYN_DATA_DIR")
    original_repo_root = voice_profile.REPO_ROOT
    try:
        with tempfile.TemporaryDirectory() as tmp:
            os.environ["ZAYN_DATA_DIR"] = tmp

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
            check("status reports canonical data dir",
                  status["data_dir"] == str(get_zayn_data_dir()))
            check("status includes expected English reference path",
                  status["expected_english_reference"].endswith(
                      "zayn_en_reference.wav"))
            check("status includes expected Arabic reference path",
                  status["expected_arabic_reference"].endswith(
                      "zayn_ar_reference.wav"))

        with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryDirectory() as repo:
            os.environ["ZAYN_DATA_DIR"] = tmp
            fake_repo = Path(repo)
            fake_profile_dir = (
                fake_repo / "data" / "voice_prompts" / "profiles" / "zayn"
            )
            fake_profile_dir.mkdir(parents=True)
            (fake_profile_dir / "profile.json").write_text(
                json.dumps(voice_profile.DEFAULT_ZAYN_PROFILE),
                encoding="utf-8",
            )
            (fake_profile_dir / "zayn_en_reference.wav").write_bytes(b"en")
            (fake_profile_dir / "zayn_ar_reference.wav").write_bytes(b"ar")
            voice_profile.REPO_ROOT = fake_repo

            migrated = voice_profile.zayn_profile_status()
            check("repo profile JSON migrates into runtime data dir",
                  Path(migrated["profile_dir"], "profile.json").is_file())
            check("repo English WAV migrates into runtime data dir",
                  migrated["english_reference_exists"] is True)
            check("repo Arabic WAV migrates into runtime data dir",
                  migrated["arabic_reference_exists"] is True)

        with tempfile.TemporaryDirectory() as tmp:
            os.environ["ZAYN_DATA_DIR"] = tmp
            voice_profile.REPO_ROOT = original_repo_root
            status = voice_profile.zayn_profile_status()
            message = voice_profile.missing_reference_message(
                "en", Path(status["expected_english_reference"]))
            check("missing reference message avoids target/debug",
                  "target/debug" not in message)
    finally:
        voice_profile.REPO_ROOT = original_repo_root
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
