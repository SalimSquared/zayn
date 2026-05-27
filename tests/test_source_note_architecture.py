"""Tests for canonical source note architecture (Stage 2)."""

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
        document = {
            "document_id": "doc_test_123",
            "original_filename": "The Flogged Imam.pdf",
            "page_count": 70,
            "parser": "pymupdf",
        }

        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, enabled=False),
        ):
            result = obsidian_workspace.ensure_document_workspace(document)
        check("returns None when Obsidian is disabled", result is None)

        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault),
        ):
            companion = obsidian_workspace.ensure_document_workspace(document)

        check("companion folder created under 01 Sources", companion is not None)
        check("companion folder exists", companion.exists())  # type: ignore[union-attr]
        check("companion folder is under 01 Sources", companion.parent == vault / "01 Sources")  # type: ignore[union-attr]

        # Source note
        source_note = companion.parent / f"{companion.name}.md"  # type: ignore[union-attr]
        check("canonical source note exists at 01 Sources/{title}.md", source_note.exists())
        content = source_note.read_text(encoding="utf-8")
        check("source note has correct heading", "# The Flogged Imam.pdf" in content)
        check("source note type is source", "type: source" in content)
        check("source note has zayn_document_id", "zayn_document_id: doc_test_123" in content)
        check("source note has ZAYN managed markers", "<!-- ZAYN:NOTES_CREATED_START -->" in content)
        check("source note has Summary section", "## Summary" in content)
        check("source note has Key Concepts section", "## Key Concepts" in content)
        check("source note has NO generic Source.md name", not content.startswith("# Source"))

        # NO generic Source.md in companion folder
        old_source = companion / "Source.md"  # type: ignore[union-attr]
        check("no generic Source.md in companion folder", not old_source.exists())

        # Subfolders
        for sub in ("Notes", "Glossaries", "Conversations", "PDF"):
            check(f"{sub}/ subfolder created", (companion / sub).exists())  # type: ignore[union-attr]

        # Reading Map in companion folder
        reading_map = companion / "Reading Map.md"  # type: ignore[union-attr]
        check("Reading Map.md created in companion folder", reading_map.exists())
        rm_content = reading_map.read_text(encoding="utf-8")
        check("Reading Map links back to source note", "[[" in rm_content)

        # Idempotency — calling again does not overwrite
        source_note.write_text("User edited content\n", encoding="utf-8")
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault),
        ):
            obsidian_workspace.ensure_document_workspace(document)
        check("ensure_document_workspace is idempotent (does not overwrite existing note)",
              source_note.read_text(encoding="utf-8") == "User edited content\n")

        # Delete removes both companion folder and source note
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault),
        ):
            deleted = obsidian_workspace.delete_document_workspace(document)
        check("delete returns True when something was removed", deleted)
        check("companion folder removed", not companion.exists())
        check("source note removed", not source_note.exists())

        # Delete is safe when nothing exists
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault),
        ):
            deleted2 = obsidian_workspace.delete_document_workspace(document)
        check("delete returns False when nothing to remove", not deleted2)

    print("\nVALIDATION PASSED — all source note architecture checks passed.")


if __name__ == "__main__":
    print("Running source note architecture tests...")
    run_tests()
