"""Tests for lazy subfolder creation in source packs."""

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


def _settings(vault: Path, *, flag: str | None = None) -> dict:
    base: dict = {
        "write_to_obsidian": True,
        "obsidian_vault_path": str(vault),
    }
    if flag:
        base[flag] = True
    return {"exports": base}


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


DOCUMENT = {
    "document_id": "doc_lazy_001",
    "original_filename": "The Flogged Imam.pdf",
}
CONVERSATION = {
    "id": "conv_001",
    "document_id": "doc_lazy_001",
    "title": "What is the Mihna?",
    "created_at": "2026-05-28T10:00:00Z",
    "updated_at": "2026-05-28T10:01:00Z",
    "metadata": {"learning_profile": ""},
    "messages": [],
}


def run_tests() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        vault = Path(tmp)

        # ensure_document_workspace creates ONLY the companion folder + source hub
        with mock.patch("engine.storage.obsidian_workspace.get_settings", return_value=_settings(vault)):
            companion = obsidian_workspace.ensure_document_workspace(DOCUMENT)

        check("companion folder exists after ensure_document_workspace", companion.exists())
        check("Notes/ NOT created eagerly", not (companion / "Notes").exists())
        check("Glossaries/ NOT created eagerly", not (companion / "Glossaries").exists())
        check("Conversations/ NOT created eagerly", not (companion / "Conversations").exists())
        check("PDF/ NOT created eagerly", not (companion / "PDF").exists())
        check("Reading Map.md NOT created eagerly", not (companion / "Reading Map.md").exists())

        # Conversations/ created only when mirror_conversation writes
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value=_settings(vault, flag="mirror_conversations"),
        ):
            conv_path = obsidian_workspace.mirror_conversation(DOCUMENT, CONVERSATION)

        check("mirror_conversation returns a path", conv_path is not None)
        check("Conversations/ created when conversation mirrored", (companion / "Conversations").exists())
        check("Notes/ still not created", not (companion / "Notes").exists())
        check("Glossaries/ still not created", not (companion / "Glossaries").exists())

        # ensure_source_subfolder creates on demand
        notes_dir = obsidian_workspace.ensure_source_subfolder(companion, "Notes")
        check("Notes/ created by ensure_source_subfolder", notes_dir.exists())
        check("returns correct path", notes_dir == companion / "Notes")

        glossaries_dir = obsidian_workspace.ensure_source_subfolder(companion, "Glossaries")
        check("Glossaries/ created by ensure_source_subfolder", glossaries_dir.exists())

        # Calling ensure_source_subfolder again is idempotent
        notes_dir2 = obsidian_workspace.ensure_source_subfolder(companion, "Notes")
        check("ensure_source_subfolder is idempotent", notes_dir2 == notes_dir and notes_dir2.exists())

        # PDF/ not created by just calling ensure_document_workspace again
        with mock.patch("engine.storage.obsidian_workspace.get_settings", return_value=_settings(vault)):
            obsidian_workspace.ensure_document_workspace(DOCUMENT)
        check("PDF/ still not created after second ensure call", not (companion / "PDF").exists())

    print("\nVALIDATION PASSED — all lazy folder checks passed.")


if __name__ == "__main__":
    print("Running source pack lazy folder tests...")
    run_tests()
