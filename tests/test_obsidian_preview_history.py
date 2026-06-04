"""Knowledge Weaving fallback preview/history safety smoke test."""

from __future__ import annotations

import copy
import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))


def main() -> int:
    tmp_ctx = tempfile.TemporaryDirectory()
    os.environ["ZAYN_DATA_DIR"] = tmp_ctx.name

    from fastapi.testclient import TestClient
    from engine.api.main import app
    from engine.knowledge_weaving import deepseek_client
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file

    vault = Path(tmp_ctx.name) / "Vault"
    vault.mkdir()
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = True
    settings["exports"]["obsidian_vault_path"] = str(vault)
    settings["knowledge_weaving"]["enabled"] = True
    settings["knowledge_weaving"]["deepseek_api_key"] = ""
    save_settings_file(settings)

    deepseek_client.is_configured = lambda: False  # type: ignore[assignment]
    client = TestClient(app)
    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    preview = client.post("/knowledge-weaving/preview", json={
        "user_note": "This is a local preview note about intentional study.",
        "destination_hint": "universal_knowledge",
        "include_vault_candidates": False,
        "allow_new_link_suggestions": False,
    })
    body = preview.json() if preview.status_code == 200 else {}
    check("fallback preview succeeds without DeepSeek", preview.status_code == 200 and body.get("destination_path", "").startswith("02 Knowledge/"))
    check("preview does not write vault note", not any(vault.rglob("*.md")))

    history = client.get("/knowledge-weaving/history")
    items = history.json().get("items", []) if history.status_code == 200 else []
    check("history shows previewed item", history.status_code == 200 and items and items[0].get("status") == "previewed")

    applied = client.post("/knowledge-weaving/apply", json={
        "plan_id": body.get("plan_id"),
        "apply_mode": "create_note",
    })
    applied_body = applied.json() if applied.status_code == 200 else {}
    check("explicit apply writes note", applied.status_code == 200 and bool(applied_body.get("created_files")))
    resolved_vault = vault.resolve()
    check(
        "applied file stays inside vault",
        all(resolved_vault in [Path(path).resolve(), *Path(path).resolve().parents] for path in applied_body.get("created_files", [])),
    )

    history2 = client.get("/knowledge-weaving/history")
    items2 = history2.json().get("items", []) if history2.status_code == 200 else []
    check("history shows applied item", history2.status_code == 200 and items2 and items2[0].get("status") == "applied")

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
