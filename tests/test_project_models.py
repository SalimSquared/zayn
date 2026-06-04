"""Validation for Zayn project data models and path normalization."""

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
    from engine.projects.models import ProjectSourceSummary, ZaynProject

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    project = store.create_project("  Scholarly   Persecution / Early Muslim Polities  ")
    check("model validates", isinstance(project, ZaynProject))
    check("human title preserved safely", project.title == "Scholarly Persecution Early Muslim Polities")
    check("slug generated", project.slug == "scholarly-persecution-early-muslim-polities")
    check("path generated", project.vault_path == "03 Projects/Scholarly Persecution Early Muslim Polities")
    check("project note path generated", project.project_note_path.endswith("/Project.md"))
    check("instructions path generated", project.instructions_path.endswith("/Instructions.md"))
    check("sources index path generated", project.sources_index_path.endswith("/Sources.md"))
    check("working memory path generated", project.working_memory_path.endswith("/Working Memory.md"))

    source = ProjectSourceSummary(
        document_id="doc_model",
        title="The Foundation",
        original_filename="The Foundation.pdf",
        file_type="pdf",
        stored_source_path="/tmp/The Foundation.pdf",
        source_type="pdf",
        page_count=70,
        parser="mistral_ocr",
        segment_count=400,
        short_description="A source about legal rulings and political legitimacy.",
        key_terms=["Fatwa", "Bay'a"],
    )
    updated = store.add_source(project, source)
    check("source id added", "doc_model" in updated.source_ids)
    check("source summary validates", updated.source_summaries[0].page_count == 70)
    check("intake summary mirrors source summary", updated.source_intake_summaries[0].document_id == "doc_model")

    reloaded = store.get_project(project.project_id)
    check("model persists after reload", reloaded is not None and reloaded.source_ids == ["doc_model"])

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
