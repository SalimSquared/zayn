"""Validation for Zayn project JSON storage."""

from __future__ import annotations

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

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    project = store.create_project("Scholarly Persecution in Early Muslim Polities")
    check("project id generated", project.project_id.startswith("project_"))
    check("slug generated", project.slug == "scholarly-persecution-in-early-muslim-polities")
    check("project paths use 03 Projects", project.vault_path.startswith("03 Projects/"))
    duplicate = store.create_project("  Scholarly   Persecution in Early Muslim Polities  ")
    check("duplicate title gets suffix", duplicate.title == "Scholarly Persecution in Early Muslim Polities 2")
    reserved = store.create_project("../")
    check("reserved/path traversal title normalized", reserved.title == "Untitled Project")

    listed = store.list_projects()
    check("created projects listed", len(listed) == 3)

    from engine.projects.models import ProjectSourceSummary

    updated = store.update_project(project, purpose_raw="Track legal-political terms.", instructions="Use source-grounding.")
    check("project updates persist", store.get_project(project.project_id).purpose_raw == "Track legal-political terms.")
    check("instructions persist", updated.instructions == "Use source-grounding.")

    summary = ProjectSourceSummary(
        document_id="doc_store",
        title="Store Source",
        original_filename="Store Source.pdf",
        file_type="pdf",
        source_type="pdf",
        page_count=12,
    )
    sourced = store.add_source(updated, summary)
    check("source id added", "doc_store" in sourced.source_ids)
    check("source persisted", store.get_project(project.project_id).source_summaries[0].document_id == "doc_store")

    archived = store.update_project(sourced, status="archived")
    check("archived hidden by default", all(item.project_id != archived.project_id for item in store.list_projects()))
    check("archived included when requested", any(item.project_id == archived.project_id for item in store.list_projects(True)))

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
