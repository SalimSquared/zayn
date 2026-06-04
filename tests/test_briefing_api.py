"""Validation for Morning Briefing and Obsidian search API routes."""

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


def _settings(vault: Path, enabled: bool = True) -> dict:
    return {
        "exports": {
            "write_to_obsidian": enabled,
            "obsidian_vault_path": str(vault),
        }
    }


def main() -> int:
    from fastapi.testclient import TestClient

    from engine.api.main import app

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    client = TestClient(app)

    resp = client.get("/briefing/today")
    check("briefing endpoint returns 200", resp.status_code == 200)
    payload = resp.json()
    check("briefing endpoint returns sections", bool(payload.get("sections")))
    check("briefing endpoint returns markdown", "Morning Briefing" in payload.get("markdown", ""))

    with tempfile.TemporaryDirectory() as tmp:
        vault = Path(tmp) / "Zayn Vault"
        vault.mkdir()
        (vault / "Daily.md").write_text("# Daily Note\n\nReview the placement plan.", encoding="utf-8")
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, enabled=True),
        ), mock.patch(
            "engine.assistant.obsidian_search.get_settings",
            return_value=_settings(vault, enabled=True),
        ):
            save_resp = client.post("/briefing/today/save")
            search_resp = client.get("/obsidian/search", params={"q": "placement"})

        check("briefing save returns 200", save_resp.status_code == 200)
        saved_path = Path(save_resp.json()["obsidian_path"])
        check("briefing markdown written", saved_path.exists())
        check("briefing saved under Assistant folder", "Assistant" in str(saved_path))
        check("obsidian search returns 200", search_resp.status_code == 200)
        check("obsidian search found result", len(search_resp.json()["results"]) == 1)

    empty_query = client.get("/obsidian/search", params={"q": ""})
    check("empty search query returns 400", empty_query.status_code == 400)

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
