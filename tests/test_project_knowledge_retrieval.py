"""Validation for project universal knowledge retrieval."""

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

    from engine.projects import service
    from engine.projects.context_engine import build_project_context_bundle
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file

    vault = Path(tmp_ctx.name) / "Vault"
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = True
    settings["exports"]["obsidian_vault_path"] = str(vault)
    save_settings_file(settings)
    (vault / "02 Knowledge" / "Terms").mkdir(parents=True)
    (vault / "02 Knowledge" / "Terms" / "Fiqh.md").write_text("# Fiqh\n\nFiqh is Islamic jurisprudence and legal reasoning.", encoding="utf-8")
    (vault / "02 Knowledge" / "Concepts").mkdir(parents=True)
    (vault / "02 Knowledge" / "Concepts" / "Political legitimacy.md").write_text("# Political legitimacy\n\nLegitimacy concerns rightful authority.", encoding="utf-8")
    project = service.create_project("Knowledge Retrieval Project")

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    bundle = build_project_context_bundle(project_id=project.project_id, user_message="How does fiqh relate to political legitimacy?")
    titles = {item.title for item in bundle.knowledge_notes}
    check("relevant 02 Knowledge notes are found", "Fiqh" in titles and "Political legitimacy" in titles)
    check("snippets included", all(item.excerpt for item in bundle.knowledge_notes))

    empty_vault = Path(tmp_ctx.name) / "EmptyVault"
    settings["exports"]["obsidian_vault_path"] = str(empty_vault)
    save_settings_file(settings)
    empty_project = service.create_project("Missing Knowledge Folder")
    empty = build_project_context_bundle(project_id=empty_project.project_id, user_message="fiqh")
    check("missing knowledge folder handled gracefully", empty.knowledge_notes == [])

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
