"""Regression test for the scholarly-persecution glossary distillation shape."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))

from engine.knowledge_weaving.note_templates import build_fallback_markdown, infer_note_type  # noqa: E402


TERMS = [
    "qaḍāʾ",
    "Alid khurūj",
    "bayʿa",
    "fatwā",
    "ṭalāq al-mukrah",
    "Miḥna",
    "khalīfat Allāh",
    "zandaqa",
    "jahmī",
    "rāfiḍī",
    "al-Naḥḥās",
    "madhāhib",
    "Mālikī",
    "Laythī",
    "Ibn Surayj",
    "al-Karkhī",
]


def main() -> int:
    user_note = "A lot of these Arabic words I don't understand. Translate and explain them in context."
    answer = "\n\n".join([f"### {term}\n\nContextual explanation for {term}." for term in TERMS])
    answer += "\n\nAnything else you want unpacked from the passage?"
    note_type = infer_note_type(hint="auto", source_text="", user_note=user_note, assistant_text=answer)
    markdown = build_fallback_markdown(
        note_type=note_type,
        title="Glossary for scholarly persecution in early Muslim polities",
        document_title="The Flogged Imām and the Drowned Grammarian",
        document_id="doc_test",
        conversation_id="conv_test",
        selected_text="",
        user_note=user_note,
        assistant_text=answer,
        candidate_titles=["Mihna", "Bay'a", "Fatwa"],
    )
    assert note_type == "source_glossary"
    for term in TERMS:
        assert term in markdown
    assert "Anything else you want unpacked" not in markdown
    assert "## Why these terms matter together" in markdown
    assert "[[The Flogged Imām and the Drowned Grammarian]]" in markdown
    print("  PASS  glossary example preserves terms, source link, synthesis, and removes residue.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
