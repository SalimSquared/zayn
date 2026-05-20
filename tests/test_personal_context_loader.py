"""Validation for Zayn's private global personal-context loader."""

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

from engine.assistant import personal_context  # noqa: E402


def _settings(path: Path | None = None, vault: Path | None = None, enabled: bool = True) -> dict:
    return {
        "personal_context": {
            "enabled": enabled,
            "working_with_salim_path": str(path) if path else "",
        },
        "exports": {
            "obsidian_vault_path": str(vault) if vault else "",
        },
    }


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    with tempfile.TemporaryDirectory() as tmp:
        explicit = Path(tmp) / "working_with_salim.md"
        explicit.write_text("Salim prefers direct but kind prioritization.", encoding="utf-8")
        with mock.patch("engine.assistant.personal_context.get_settings", return_value=_settings(path=explicit)):
            content, path = personal_context.load_personal_context()
            status = personal_context.personal_context_status()
        check("explicit context file loads", path == explicit and "prioritization" in content)
        check("status reports loaded context", status["loaded"] and status["char_count"] > 0)
        check("status does not expose full content", "content" not in status)
        with mock.patch("engine.assistant.personal_context.get_settings", return_value=_settings(path=explicit)):
            from fastapi.testclient import TestClient
            from engine.api.main import app

            response = TestClient(app).get("/assistant/personal-context/status")
        check("status endpoint returns loaded context", response.status_code == 200 and response.json()["loaded"])
        check("status endpoint does not expose content", "content" not in response.json())

        vault = Path(tmp) / "Vault"
        vault.mkdir()
        vault_context = vault / "working_with_salim.md"
        vault_context.write_text("Vault root personal context.", encoding="utf-8")
        with mock.patch("engine.assistant.personal_context.get_settings", return_value=_settings(vault=vault)):
            content, path = personal_context.load_personal_context()
        check("vault fallback finds context", path == vault_context and "Vault root" in content)

        missing = Path(tmp) / "missing.md"
        with mock.patch("engine.assistant.personal_context.get_settings", return_value=_settings(path=missing)):
            content, path = personal_context.load_personal_context()
            status = personal_context.personal_context_status()
        check("missing context does not crash", content == "" and path == missing)
        check("missing context reports warning", bool(status["warning"]))

        with mock.patch("engine.assistant.personal_context.get_settings", return_value=_settings(path=explicit, enabled=False)):
            content, path = personal_context.load_personal_context()
            status = personal_context.personal_context_status()
        check("disabled context does not load content", content == "" and path == explicit)
        check("disabled status is explicit", status["enabled"] is False)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
