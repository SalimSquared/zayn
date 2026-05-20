"""Validation for local Obsidian vault keyword search."""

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

from engine.assistant import obsidian_search  # noqa: E402


def _settings(vault: Path | None) -> dict:
    return {"exports": {"obsidian_vault_path": str(vault) if vault else ""}}


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    with mock.patch(
        "engine.assistant.obsidian_search.get_settings",
        return_value=_settings(None),
    ):
        missing = obsidian_search.search_vault("placement")
    check("missing vault reports error", missing["status"] == "error")

    with tempfile.TemporaryDirectory() as tmp:
        vault = Path(tmp) / "Zayn Vault"
        vault.mkdir()
        (vault / "Research.md").write_text(
            "# Research Placement\n\nThis note mentions placement strategy and supervision.",
            encoding="utf-8",
        )
        (vault / "Unrelated.md").write_text("# Cooking\n\nNo relevant phrase here.", encoding="utf-8")
        hidden = vault / ".obsidian"
        hidden.mkdir()
        (hidden / "Private.md").write_text("# Placement Secret\n\nShould not be searched.", encoding="utf-8")

        with mock.patch(
            "engine.assistant.obsidian_search.get_settings",
            return_value=_settings(vault),
        ):
            result = obsidian_search.search_vault("placement strategy")

    check("search returns ok", result["status"] == "ok")
    check("search finds markdown note", len(result["results"]) == 1)
    check("result title uses heading", result["results"][0]["title"] == "Research Placement")
    check("snippet includes query", "placement strategy" in result["results"][0]["snippet"].lower())
    check("obsidian config folder excluded", ".obsidian" not in result["results"][0]["path"])

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
