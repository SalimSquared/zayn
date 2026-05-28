"""Tests for source pack folder structure (Stage 1 of refinement mission)."""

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

from engine.storage import obsidian_workspace  # noqa: E402
from engine.knowledge_weaving.vault_index import document_folder_title  # noqa: E402


def _settings(vault: Path, *, enabled: bool = True) -> dict:
    return {
        "exports": {
            "write_to_obsidian": enabled,
            "obsidian_vault_path": str(vault),
        }
    }


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


def run_tests() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        vault = Path(tmp)

        doc_with_pdf_filename = {
            "document_id": "doc_001",
            "original_filename": "The Foundation_ Why a Divorce Ruling Could Get You Killed.pdf",
        }

        # document_folder_title strips .pdf and normalizes
        folder_name = document_folder_title(doc_with_pdf_filename)
        check("folder title has no .pdf", ".pdf" not in folder_name)
        check("folder title normalizes underscore-space", "Foundation - Why" in folder_name)

        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault),
        ):
            companion = obsidian_workspace.ensure_document_workspace(doc_with_pdf_filename)

        check("companion folder created", companion is not None and companion.exists())
        check("companion folder under 01 Sources", companion.parent == vault / "01 Sources")
        check("companion folder has no .pdf in name", not companion.name.endswith(".pdf"))

        # Source hub lives INSIDE companion folder
        source_hub = companion / f"{companion.name}.md"
        check("source hub exists inside companion folder", source_hub.exists())

        content = source_hub.read_text(encoding="utf-8")
        check("source hub frontmatter starts with ---", content.startswith("---"))
        check("source hub type is source", "type: source" in content)
        check("source hub heading has no .pdf", ".pdf" not in content.split("\n")[content.count("---", 0, content.index("# "))])

        # No generic Source.md
        old_source = companion / "Source.md"
        check("no generic Source.md in companion", not old_source.exists())

        # Old sibling note not created
        sibling = companion.parent / f"{companion.name}.md"
        check("no sibling source note outside folder", not sibling.exists())

        # document_workspace_dir and source_note_path agree
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault),
        ):
            workspace = obsidian_workspace.document_workspace_dir(doc_with_pdf_filename)
            note_path = obsidian_workspace.source_note_path(doc_with_pdf_filename)

        check("document_workspace_dir matches companion", workspace == companion)
        check("source_note_path is inside companion", note_path == companion / f"{companion.name}.md")
        check("source_note_path has no .pdf in stem", ".pdf" not in note_path.stem)

        # Test with a simple filename too
        doc_simple = {"document_id": "doc_002", "original_filename": "Al Tawhid.pdf"}
        folder2 = document_folder_title(doc_simple)
        check("simple filename gives clean title", folder2 == "Al Tawhid")

    print("\nVALIDATION PASSED — all source pack architecture checks passed.")


if __name__ == "__main__":
    print("Running source pack architecture tests...")
    run_tests()
