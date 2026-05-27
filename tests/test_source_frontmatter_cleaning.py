"""Tests for frontmatter source field cleaning (Stage 3)."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.knowledge_weaving.note_templates import frontmatter, build_fallback_markdown  # noqa: E402


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


def run_tests() -> None:
    fm = frontmatter("concept_note", "The Flogged Imam", "doc_123", "conv_456")

    check("frontmatter source field has no [[brackets]]", "[[" not in fm)
    check("frontmatter source_note field present", "source_note: The Flogged Imam" in fm)
    check("frontmatter source field is plain text", "source: The Flogged Imam" in fm)
    check("frontmatter has type field", "type: concept" in fm)
    check("frontmatter has zayn_document_id", 'zayn_document_id: "doc_123"' in fm)
    check("frontmatter has zayn_conversation_id", 'zayn_conversation_id: "conv_456"' in fm)
    check("frontmatter has tags", "tags:" in fm)
    check("frontmatter has zayn/weaved tag", "- zayn/weaved" in fm)

    fm_no_conv = frontmatter("source_glossary", "My Book", "doc_999", None)
    check("frontmatter without conversation omits conversation_id", "zayn_conversation_id" not in fm_no_conv)
    check("glossary tag includes glossary type", "note/glossary" in fm_no_conv)

    # Ensure body can still use [[wikilinks]] — only frontmatter is affected
    md = build_fallback_markdown(
        note_type="concept_note",
        title="Test Note",
        document_title="The Flogged Imam",
        document_id="doc_123",
        conversation_id=None,
        selected_text="Some selected text.",
        user_note="",
        assistant_text="",
        candidate_titles=["Fiqh"],
    )
    check("body still uses [[wikilinks]]", "[[The Flogged Imam]]" in md)
    check("frontmatter in fallback has no brackets", "source: The Flogged Imam" in md.split("---")[1])
    check("frontmatter in fallback has no brackets (double check)", "[[The Flogged Imam]]" not in md.split("---")[1])

    print("\nVALIDATION PASSED — all frontmatter cleaning checks passed.")


if __name__ == "__main__":
    print("Running source frontmatter cleaning tests...")
    run_tests()
