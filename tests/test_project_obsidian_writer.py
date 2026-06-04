"""Validation for Obsidian project workspace writes."""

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

    from engine.projects import store
    from engine.projects.models import ProjectSourceSummary
    from engine.projects.obsidian_project_writer import (
        ensure_project_workspace,
        project_source_note_relative,
        update_project_sources,
    )
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file

    vault = Path(tmp_ctx.name) / "Vault"
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = True
    settings["exports"]["obsidian_vault_path"] = str(vault)
    save_settings_file(settings)

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    project = store.create_project("Tawhid Research")
    paths = ensure_project_workspace(project)
    check("project note created", Path(paths["project_note"]).exists())
    check("instructions created", Path(paths["instructions"]).exists())
    check("sources created", Path(paths["sources"]).exists())
    check("working memory created", Path(paths["working_memory"]).exists())
    check("sources folder not created before sources", not (vault / project.vault_path / "Sources").exists())

    sources_path = vault / project.sources_index_path
    sources_path.write_text(
        "# Sources\n\nUser note stays.\n\n## Core Sources\n\n<!-- ZAYN:CORE_SOURCES_START -->\nold\n<!-- ZAYN:CORE_SOURCES_END -->\n",
        encoding="utf-8",
    )
    summary = ProjectSourceSummary(
        document_id="doc_1",
        title="Al Tawhid",
        original_filename="Al Tawhid.pdf",
        file_type="pdf",
        source_type="pdf",
        page_count=220,
        parser="pymupdf",
        segment_count=1000,
        rough_topic="Al Tawhid",
        key_terms=["Tawhid"],
        source_note_path="01 Sources/Al Tawhid/Al Tawhid.md",
        created_at=store.utc_now_iso(),
        updated_at=store.utc_now_iso(),
    )
    summary.project_source_path = project_source_note_relative(project, summary)
    project = store.add_source(project, summary)
    update_project_sources(project)
    text = sources_path.read_text(encoding="utf-8")
    check("managed source added", "Al Tawhid" in text and "doc_1" in text)
    check("user text preserved", "User note stays." in text)
    check("project source pack created lazily", (vault / summary.project_source_path).exists())
    check("no eager notes folder", not (vault / project.vault_path / "Notes").exists())

    project_note = vault / project.project_note_path
    project_note.write_text(
        "# Tawhid Research\n\nUser project thought stays.\n\n## Purpose\n\n<!-- ZAYN:PURPOSE_START -->\nold\n<!-- ZAYN:PURPOSE_END -->\n",
        encoding="utf-8",
    )
    project = store.update_project(project, purpose_raw="Understand Tawhid through source-grounded reading.")
    from engine.projects.obsidian_project_writer import update_project_note

    update_project_note(project)
    note_text = project_note.read_text(encoding="utf-8")
    check("managed project purpose updated", "Understand Tawhid through source-grounded reading." in note_text)
    check("project user text preserved", "User project thought stays." in note_text)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
