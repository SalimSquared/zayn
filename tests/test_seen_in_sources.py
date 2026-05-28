"""Tests for Seen in Sources generation (descriptive context, clean titles, no duplicates)."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.knowledge_weaving.note_templates import build_seed_term_note  # noqa: E402
from engine.knowledge_weaving.obsidian_writer import (  # noqa: E402
    append_link_to_managed_section,
    append_managed_section,
)


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


def run_tests() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)

        # Seed note uses clean source title, no .pdf
        md = build_seed_term_note(
            title="Fiqh",
            source_title="The Foundation - Why a Divorce Ruling Could Get You Killed",
            context_excerpt="Fiqh appears as a legal-religious authority concept tied to political legitimacy.",
        )
        check("Seen in Sources uses clean source title", "The Foundation - Why a Divorce Ruling Could Get You Killed" in md)
        check("Seen in Sources has no .pdf in source link", ".pdf" not in md.split("SEEN_IN_SOURCES")[1].split("SEEN_IN_SOURCES")[0])
        check("Seen in Sources has descriptive context", "legal-religious authority concept" in md)
        check("Seen in Sources is a wikilink", "[[The Foundation - Why a Divorce Ruling Could Get You Killed]]" in md)

        # Without context excerpt, bare link is acceptable
        md2 = build_seed_term_note(
            title="Mihna",
            source_title="The Foundation - Why a Divorce Ruling Could Get You Killed",
        )
        check("bare Seen in Sources link when no context", "[[The Foundation - Why a Divorce Ruling Could Get You Killed]]" in md2)
        check("no .pdf in bare link", ".pdf" not in md2)

        # append_link_to_managed_section does not duplicate
        note = tmp_path / "Fiqh.md"
        note.write_text(md, encoding="utf-8")
        original_count = md.count("The Foundation")

        # First add: new source
        added = append_link_to_managed_section(note, "Seen in Sources", "- [[Another Source]] — context here")
        check("append_link_to_managed_section returns True for new entry", added)
        content = note.read_text(encoding="utf-8")
        check("new entry appears in Seen in Sources", "Another Source" in content)

        # Second add: same entry not duplicated
        added2 = append_link_to_managed_section(note, "Seen in Sources", "- [[Another Source]] — context here")
        check("append_link_to_managed_section returns False for duplicate", not added2)
        content2 = note.read_text(encoding="utf-8")
        check("duplicate not written twice", content2.count("Another Source") == 1)

        # append_managed_section (full replace) still works for first creation
        fresh_note = tmp_path / "Fresh.md"
        append_managed_section(fresh_note, "Seen in Sources", "- [[Source A]] — initial entry")
        fc = fresh_note.read_text(encoding="utf-8")
        check("append_managed_section creates section if missing", "Source A" in fc)
        check("created section has ZAYN markers", "<!-- ZAYN:SEEN_IN_SOURCES_START -->" in fc)

        # Managed section update preserves existing entries
        append_link_to_managed_section(fresh_note, "Seen in Sources", "- [[Source B]] — second entry")
        fc2 = fresh_note.read_text(encoding="utf-8")
        check("Source A preserved after adding Source B", "Source A" in fc2)
        check("Source B added", "Source B" in fc2)

    print("\nVALIDATION PASSED — all Seen in Sources checks passed.")


if __name__ == "__main__":
    print("Running Seen in Sources tests...")
    run_tests()
