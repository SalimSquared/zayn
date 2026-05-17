"""Validation for Markdown learning-profile loading."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path
from unittest import mock

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.assistant import learning_profiles  # noqa: E402


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    with tempfile.TemporaryDirectory() as tmp:
        deep = Path(tmp) / "deeplearning.md"
        academic = Path(tmp) / "academicstudy.md"
        deep.write_text("Deep profile: active recall and big map.", encoding="utf-8")
        academic.write_text("Academic profile: primary sources.", encoding="utf-8")

        with mock.patch.dict(os.environ, {
            "ZAYN_DEEP_LEARNING_PROFILE_PATH": str(deep),
            "ZAYN_ACADEMIC_STUDY_PROFILE_PATH": str(academic),
            "ZAYN_DEFAULT_LEARNING_PROFILE": "academic_study",
        }):
            profile_id, content, path = learning_profiles.load_profile("deep_learning")
            check("explicit deep profile loads",
                  profile_id == "deep_learning" and "active recall" in content and path == deep)
            status = learning_profiles.profiles_status()
            check("status reports both profiles loaded",
                  status["profiles"]["deep_learning"]["loaded"]
                  and status["profiles"]["academic_study"]["loaded"])
            check("default profile comes from settings/env",
                  status["default_profile"] == "academic_study")
            check("status does not expose full content",
                  "content" not in status["profiles"]["deep_learning"])

        with mock.patch.dict(os.environ, {
            "ZAYN_DEEP_LEARNING_PROFILE_PATH": str(Path(tmp) / "missing.md"),
            "ZAYN_ACADEMIC_STUDY_PROFILE_PATH": str(Path(tmp) / "missing2.md"),
        }, clear=False):
            profile_id, content, path = learning_profiles.load_profile("not-real")
            check("invalid profile falls back safely",
                  profile_id in {"deep_learning", "academic_study"} and isinstance(content, str))
            missing = learning_profiles.profile_status("deep_learning")
            check("missing profile does not crash", missing["loaded"] in {True, False})

    learning_profiles.set_document_profile_id("doc_profile_test", "academic_study")
    check("document profile selection is persisted",
          learning_profiles.get_document_profile_id("doc_profile_test") == "academic_study")

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
