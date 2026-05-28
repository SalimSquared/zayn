"""Tests for empty section hiding in Obsidian notes."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.knowledge_weaving.note_templates import (  # noqa: E402
    build_seed_concept_note,
    build_seed_term_note,
)
from engine.knowledge_weaving.obsidian_writer import append_link_to_managed_section  # noqa: E402


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


def run_tests() -> None:
    # Term note: no empty Related section
    term_md = build_seed_term_note(
        title="Qadi",
        source_title="The Flogged Imam",
        context_excerpt="",
    )
    check("term seed has no empty Related markers", "<!-- ZAYN:RELATED_START -->" not in term_md)
    check("term seed has no ## Related section", "## Related" not in term_md)
    check("term seed still has Seen in Sources", "<!-- ZAYN:SEEN_IN_SOURCES_START -->" in term_md)

    # Term note WITH context: no empty Related
    term_with_ctx = build_seed_term_note(
        title="Fatwa",
        source_title="The Flogged Imam",
        context_excerpt="A fatwa is a legal opinion issued by a qualified scholar.",
    )
    check("term with context still has no Related markers", "<!-- ZAYN:RELATED_START -->" not in term_with_ctx)
    check("Seen in Sources has context", "legal opinion" in term_with_ctx)

    # Concept note: no empty Related section
    concept_md = build_seed_concept_note(
        title="Political Legitimacy",
        source_title="The Flogged Imam",
        context_excerpt="",
    )
    check("concept seed has no Related markers", "<!-- ZAYN:RELATED_START -->" not in concept_md)
    check("concept seed has no ## Related section", "## Related" not in concept_md)
    check("concept seed still has Seen in Sources", "<!-- ZAYN:SEEN_IN_SOURCES_START -->" in concept_md)

    # Source hub template: no Reading Map link by default
    with tempfile.TemporaryDirectory() as tmp:
        from unittest import mock
        from engine.storage import obsidian_workspace

        vault = Path(tmp)
        document = {
            "document_id": "doc_empty_001",
            "original_filename": "Test Source.pdf",
        }
        with mock.patch(
            "engine.storage.obsidian_workspace.get_settings",
            return_value={"exports": {"write_to_obsidian": True, "obsidian_vault_path": str(vault)}},
        ):
            companion = obsidian_workspace.ensure_document_workspace(document)

        source_hub = companion / f"{companion.name}.md"
        hub_content = source_hub.read_text(encoding="utf-8")

        check("source hub has no empty Summary markers", "<!-- ZAYN:SUMMARY_START -->" not in hub_content)
        check("source hub has no empty Key Concepts markers", "<!-- ZAYN:KEY_CONCEPTS_START -->" not in hub_content)
        check("source hub has no Reading Map section", "Reading Map" not in hub_content)
        check("source hub has useful placeholder text", "Zayn has not" in hub_content)
        check("source hub has NOTES_CREATED markers", "<!-- ZAYN:NOTES_CREATED_START -->" in hub_content)
        check("source hub has KNOWLEDGE_LINKS markers", "<!-- ZAYN:KNOWLEDGE_LINKS_START -->" in hub_content)

        # append_link_to_managed_section: Related section NOT created when no content
        fresh = tmp / Path("test_related.md")
        # Write a note with only Seen in Sources
        fresh_note = vault / "Concept.md"
        fresh_note.write_text(
            "---\ntype: concept\n---\n\n# Test Concept\n\n## Seen in Sources\n\n<!-- ZAYN:SEEN_IN_SOURCES_START -->\n<!-- ZAYN:SEEN_IN_SOURCES_END -->\n",
            encoding="utf-8",
        )
        # Adding to existing section works
        append_link_to_managed_section(fresh_note, "Seen in Sources", "- [[Some Source]]")
        content = fresh_note.read_text(encoding="utf-8")
        check("append to existing section works", "Some Source" in content)
        check("no spurious Related section added", "## Related" not in content)

    print("\nVALIDATION PASSED — all empty section checks passed.")


if __name__ == "__main__":
    print("Running empty section hiding tests...")
    run_tests()
