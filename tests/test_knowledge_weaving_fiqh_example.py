"""Tests for the Fiqh example case (Stage 16) — the full integration scenario."""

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

from engine.knowledge_weaving import knowledge_registry, link_resolver  # noqa: E402
from engine.knowledge_weaving.note_templates import build_seed_note  # noqa: E402
from engine.knowledge_weaving.vault_index import VaultIndexEntry  # noqa: E402


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


def run_tests() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        vault = Path(tmp)
        reg_path = vault / "knowledge_registry.json"
        source_dir = vault / "01 Sources"
        source_dir.mkdir(parents=True, exist_ok=True)

        source_note = source_dir / "The Flogged Imam and the Drowned Grammarian.md"
        source_note.write_text("""\
# The Flogged Imam and the Drowned Grammarian

---
type: source
zayn_document_id: doc_flogged
---

## Notes Created From This Source

<!-- ZAYN:NOTES_CREATED_START -->
<!-- ZAYN:NOTES_CREATED_END -->
""", encoding="utf-8")

        fiqh_path = vault / "02 Knowledge/Terms/Fiqh.md"

        generated_md = """\
# Glossary for scholarly persecution in early Muslim polities

---
type: glossary
source: The Flogged Imam and the Drowned Grammarian
source_note: The Flogged Imam and the Drowned Grammarian
---

The caliph was the imam of the community, and his authority was a matter of [[fiqh]].
This connects to [[Mihna]] and broader questions about [[Political legitimacy in Islamic history]].
"""

        fm_section = generated_md.split("---")[1]
        check("generated note frontmatter has no [[brackets]]", "[[" not in fm_section)
        check("frontmatter source is plain text", "source: The Flogged Imam" in fm_section)

        with mock.patch.object(knowledge_registry, "REGISTRY_PATH", reg_path):
            entries: list[VaultIndexEntry] = []
            resolved = link_resolver.resolve_all_links(generated_md, index_entries=entries)

        fiqh_result = next((r for r in resolved if r.raw_link.lower() == "fiqh"), None)
        check("[[fiqh]] is detected as missing", fiqh_result is not None)
        check("[[fiqh]] recommended action is create_seed_note or queue",
              fiqh_result is not None and fiqh_result.recommended_action in ("create_seed_note", "queue"))
        check("[[fiqh]] has global scope", fiqh_result is not None and fiqh_result.scope == "global")
        check("[[fiqh]] is classified as term", fiqh_result is not None and fiqh_result.likely_type == "term")
        check("[[fiqh]] suggested path is in 02 Knowledge/Terms",
              fiqh_result is not None and "02 Knowledge/Terms" in fiqh_result.suggested_path)

        seed_md = build_seed_note(
            title="Fiqh",
            note_type="term",
            source_title="The Flogged Imam and the Drowned Grammarian",
            context_excerpt="fiqh appears as a legal-religious authority concept tied to political legitimacy.",
            aliases=["fiqh", "Islamic jurisprudence", "فقه"],
        )
        fiqh_path.parent.mkdir(parents=True, exist_ok=True)
        fiqh_path.write_text(seed_md, encoding="utf-8")

        check("Fiqh seed note created in 02 Knowledge/Terms", fiqh_path.exists())
        fiqh_content = fiqh_path.read_text(encoding="utf-8")
        check("Fiqh seed note type is term", "type: term" in fiqh_content)
        check("Fiqh seed note links to source", "[[The Flogged Imam and the Drowned Grammarian]]" in fiqh_content)
        check("Fiqh seed note has context excerpt", "legal-religious authority" in fiqh_content)
        check("Fiqh seed note frontmatter has no [[brackets]]", "[[" not in fiqh_content.split("---")[1])

        with mock.patch.object(knowledge_registry, "REGISTRY_PATH", reg_path):
            knowledge_registry.register_note(
                title="Fiqh",
                path="02 Knowledge/Terms/Fiqh.md",
                note_type="term",
                aliases=["fiqh", "Islamic jurisprudence", "فقه"],
            )

            vault_entries = [
                VaultIndexEntry(
                    title="Fiqh",
                    path="02 Knowledge/Terms/Fiqh.md",
                    note_type="term",
                    aliases=["fiqh", "Islamic jurisprudence", "فقه"],
                )
            ]
            resolved2 = link_resolver.resolve_all_links(generated_md, index_entries=vault_entries)

        fiqh_result2 = next((r for r in resolved2 if r.raw_link.lower() == "fiqh"), None)
        check("after creation, [[fiqh]] resolves as existing",
              fiqh_result2 is not None and fiqh_result2.exists)
        check("after creation, [[fiqh]] canonical title is Fiqh",
              fiqh_result2 is not None and fiqh_result2.canonical_title == "Fiqh")
        check("after creation, [[fiqh]] recommended action is use_existing",
              fiqh_result2 is not None and fiqh_result2.recommended_action == "use_existing")

    print("\nVALIDATION PASSED — all Fiqh example checks passed.")


if __name__ == "__main__":
    print("Running Fiqh example integration tests...")
    run_tests()
