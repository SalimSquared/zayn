"""Tests for universal seed note creation (Stage 7)."""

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
    SEED_NOTE_FOLDERS,
    build_seed_concept_note,
    build_seed_note,
    build_seed_term_note,
)


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


def run_tests() -> None:
    check("term folder is 02 Knowledge/Terms", SEED_NOTE_FOLDERS["term"] == "02 Knowledge/Terms")
    check("concept folder is 02 Knowledge/Concepts", SEED_NOTE_FOLDERS["concept"] == "02 Knowledge/Concepts")
    check("claim folder is 02 Knowledge/Claims", SEED_NOTE_FOLDERS["claim"] == "02 Knowledge/Claims")
    check("question folder is 02 Knowledge/Questions", SEED_NOTE_FOLDERS["question"] == "02 Knowledge/Questions")
    check("person folder is 02 Knowledge/People", SEED_NOTE_FOLDERS["person"] == "02 Knowledge/People")

    md = build_seed_term_note(
        title="Fiqh",
        source_title="The Flogged Imam",
        context_excerpt="Fiqh appears as a legal-religious authority concept.",
        aliases=["fiqh", "Islamic jurisprudence", "فقه"],
    )
    check("seed term note has correct heading", "# Fiqh" in md)
    check("seed term note type is term", "type: term" in md)
    check("seed term note status is seed", "status: seed" in md)
    check("seed term note has aliases", "aliases:" in md)
    check("seed term note has 'fiqh' alias", "- fiqh" in md)
    check("seed term note links back to source", "[[The Flogged Imam]]" in md)
    check("seed term note has Seen in Sources managed section", "<!-- ZAYN:SEEN_IN_SOURCES_START -->" in md)
    check("seed term note has context in Seen in Sources", "Fiqh appears as a legal" in md)
    check("seed term note has NO empty Related section", "<!-- ZAYN:RELATED_START -->" not in md)
    check("seed term note created_by Zayn", "created_by: Zayn" in md)
    check("seed term note frontmatter has no [[brackets]]", "[[" not in md.split("---")[1])

    md2 = build_seed_concept_note(
        title="Political legitimacy in Islamic history",
        source_title="The Flogged Imam",
        context_excerpt="Political legitimacy appears in relation to caliphal authority.",
    )
    check("seed concept note has correct heading", "# Political legitimacy in Islamic history" in md2)
    check("seed concept note type is concept", "type: concept" in md2)
    check("seed concept note links back to source", "[[The Flogged Imam]]" in md2)
    check("seed concept note has Seen in Sources", "<!-- ZAYN:SEEN_IN_SOURCES_START -->" in md2)

    term_md = build_seed_note(title="Fatwa", note_type="term", source_title="My Source")
    check("build_seed_note(term) returns term note", "type: term" in term_md)

    concept_md = build_seed_note(title="Bay'a Theory", note_type="concept", source_title="My Source")
    check("build_seed_note(concept) returns concept note", "type: concept" in concept_md)

    check("term seed status is seed", "status: seed" in term_md)
    check("concept seed status is seed", "status: seed" in concept_md)

    print("\nVALIDATION PASSED — all universal seed note checks passed.")


if __name__ == "__main__":
    print("Running universal seed note tests...")
    run_tests()
