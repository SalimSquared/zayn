"""Tests for canonical source pack architecture (source note inside folder, lazy subfolders)."""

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

        # Title should be clean (no .pdf)
        check("companion folder name has no .pdf", not companion.name.endswith(".pdf"))  # type: ignore[union-attr]
        check("companion folder uses clean title", companion.name == "The Flogged Imam")  # type: ignore[union-attr]

        # Source hub note lives INSIDE the companion folder
        source_note = companion / f"{companion.name}.md"  # type: ignore[union-attr]
        check("canonical source note exists inside companion folder", source_note.exists())
        content = source_note.read_text(encoding="utf-8")
        check("source note heading uses clean title (no .pdf)", "# The Flogged Imam" in content)
        check("source note heading has NO .pdf extension", "# The Flogged Imam.pdf" not in content)
        check("source note type is source", "type: source" in content)
        check("source note has zayn_document_id", "zayn_document_id: doc_test_123" in content)
        check("source note has ZAYN:NOTES_CREATED markers", "<!-- ZAYN:NOTES_CREATED_START -->" in content)
        check("source note has ZAYN:KNOWLEDGE_LINKS markers", "<!-- ZAYN:KNOWLEDGE_LINKS_START -->" in content)
        check("source note has useful placeholder text", "Zayn has not written a source overview yet" in content)
        check("source note has NO generic Source.md name", not content.startswith("# Source"))
        check("source note has NO reading map link by default", "Reading Map" not in content)

        # Sibling source note should NOT exist (old pattern)
        old_sibling = companion.parent / f"{companion.name}.md"  # type: ignore[union-attr]
        check("no sibling source note outside folder", not old_sibling.exists())

        # Subfolders should NOT be created eagerly
        check("Notes/ NOT created by default", not (companion / "Notes").exists())  # type: ignore[union-attr]
        check("Glossaries/ NOT created by default", not (companion / "Glossaries").exists())  # type: ignore[union-attr]
        check("Conversations/ NOT created by default", not (companion / "Conversations").exists())  # type: ignore[union-attr]
        check("PDF/ NOT created by default", not (companion / "PDF").exists())  # type: ignore[union-attr]

        # Reading Map should NOT be created by default
        reading_map = companion / "Reading Map.md"  # type: ignore[union-attr]
        check("Reading Map NOT created by default", not reading_map.exists())

        # ensure_source_subfolder creates lazily
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault),
        ):
            notes_dir = obsidian_workspace.ensure_source_subfolder(companion, "Notes")
        check("ensure_source_subfolder creates Notes/ on demand", notes_dir.exists())
        check("ensure_source_subfolder returns correct path", notes_dir == companion / "Notes")

        # Idempotency — calling again does not overwrite existing note
        source_note.write_text("User edited content\n", encoding="utf-8")
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault),
        ):
            obsidian_workspace.ensure_document_workspace(document)
        check("ensure_document_workspace is idempotent",
              source_note.read_text(encoding="utf-8") == "User edited content\n")

        # Delete removes the companion folder (which contains source note)
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault),
        ):
            deleted = obsidian_workspace.delete_document_workspace(document)
        check("delete returns True when something was removed", deleted)
        check("companion folder removed", not companion.exists())
        check("source note removed (was inside companion)", not source_note.exists())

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
