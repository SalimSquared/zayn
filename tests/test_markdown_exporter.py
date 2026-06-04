"""Tests for Markdown Exporter."""

import sys
from pathlib import Path
import tempfile
from unittest import mock
sys.path.insert(0, str(Path(__file__).parents[1]))

from engine.assistant.artifact_export import export_artifact_to_markdown, export_notes_to_markdown

def test_export_artifact():
    artifact = {
        "artifact_type": "study_guide",
        "document_id": "doc_123",
        "created_at": "2026-05-16T12:00:00Z",
        "title": "My Study Guide",
        "content": "This is the content.",
        "active_segment_id": "seg_1",
    }
    
    result = export_artifact_to_markdown(artifact, "Test Doc", "test.pdf", write_to_file=False)
    
    md = result["markdown"]
    assert "source: Zayn" in md
    assert 'document_id: "doc_123"' in md
    assert "type: study_guide" in md
    assert "# My Study Guide" in md
    assert "**Focused segment:** `seg_1`" in md
    assert "This is the content." in md

def test_export_notes():
    notes = [
        {"content": "Note 1", "created_at": "2026-05-16", "segment_id": "s1"},
        {"content": "Note 2", "created_at": "2026-05-16"}
    ]
    
    result = export_notes_to_markdown(notes, "Test Doc", "test.pdf", "doc_123", write_to_file=False)
    
    md = result["markdown"]
    assert "type: notes" in md
    assert "Note 1" in md
    assert "Note 2" in md
    assert "s1" in md

def test_obsidian_export_uses_document_folder_not_app_folder():
    artifact = {
        "artifact_type": "study_guide",
        "document_id": "doc_123",
        "created_at": "2026-05-16T12:00:00Z",
        "title": "My Study Guide",
        "content": "This is the content.",
    }
    with tempfile.TemporaryDirectory() as tmp:
        vault = Path(tmp) / "Vault"
        settings = {
            "exports": {
                "write_to_obsidian": True,
                "obsidian_vault_path": str(vault),
                "obsidian_root_folder": "Zayn",
                "overwrite_existing": False,
            }
        }
        with mock.patch("engine.assistant.artifact_export.get_settings", return_value=settings):
            result = export_artifact_to_markdown(artifact, "Test Doc.pdf", "test.pdf", write_to_file=True)
        exported = Path(result["exported_path"])
        assert exported.exists()
        assert "Documents/Test Doc.pdf/Artifacts/Study Guides" in exported.as_posix()
        assert not (vault / "Zayn").exists()

def main() -> int:
    print("Running markdown exporter tests...")
    test_export_artifact()
    test_export_notes()
    test_obsidian_export_uses_document_folder_not_app_folder()
    print("  PASS  all markdown exporter tests.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
