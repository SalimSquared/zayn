"""Tests for missing link resolver (Stage 6)."""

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

from engine.knowledge_weaving import link_resolver, knowledge_registry  # noqa: E402
from engine.knowledge_weaving.vault_index import VaultIndexEntry  # noqa: E402


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


def _entry(title: str, path: str, note_type: str = "term", aliases: list[str] | None = None) -> VaultIndexEntry:
    return VaultIndexEntry(title=title, path=path, note_type=note_type, aliases=aliases or [title.lower()])


def run_tests() -> None:
    md = "The [[fiqh]] concept is central to [[Caliph|caliphal]] authority and [[Mihna]]."
    links = link_resolver.parse_wikilinks(md)
    check("parse_wikilinks finds fiqh", "fiqh" in links)
    check("parse_wikilinks finds Mihna", "Mihna" in links)
    check("parse_wikilinks strips display text from piped links", "Caliph" in links)
    check("parse_wikilinks does not include display text 'caliphal'", "caliphal" not in links)

    entries = [
        _entry("Fiqh", "02 Knowledge/Terms/Fiqh.md", aliases=["fiqh", "Islamic jurisprudence"]),
        _entry("Mihna", "02 Knowledge/Terms/Mihna.md", aliases=["mihna"]),
    ]
    with tempfile.TemporaryDirectory() as tmp:
        reg_path = Path(tmp) / "knowledge_registry.json"
        with mock.patch.object(knowledge_registry, "REGISTRY_PATH", reg_path):
            result = link_resolver.resolve_link("Fiqh", index_entries=entries)
            check("existing note resolves to use_existing", result.recommended_action == "use_existing")
            check("existing note exists=True", result.exists)
            check("existing note returns canonical title", result.canonical_title == "Fiqh")

            result_alias = link_resolver.resolve_link("fiqh", index_entries=entries)
            check("fiqh alias resolves to existing Fiqh", result_alias.exists)
            check("fiqh alias recommended_action is use_existing", result_alias.recommended_action == "use_existing")

            result_missing = link_resolver.resolve_link("Bay'a", index_entries=entries)
            check("missing term recommended action is create_seed_note or queue",
                  result_missing.recommended_action in ("create_seed_note", "queue"))
            check("missing term exists=False", not result_missing.exists)
            check("missing term has suggested_path", len(result_missing.suggested_path) > 0)
            check("missing term suggested path is in 02 Knowledge",
                  result_missing.suggested_path.startswith("02 Knowledge"))

            result_vague = link_resolver.resolve_link("this", index_entries=entries)
            check("vague link is rejected", result_vague.recommended_action == "reject")

            result_short = link_resolver.resolve_link("it", index_entries=entries)
            check("very short link is rejected", result_short.recommended_action == "reject")

            result_claim = link_resolver.resolve_link("law was religion and religion was law", index_entries=entries)
            check("long claim is queued or left unresolved",
                  result_claim.recommended_action in ("queue", "leave_unresolved"))

            md2 = "The [[fiqh]] concept is related to [[bay'a]] and the [[Mihna]]."
            all_results = link_resolver.resolve_all_links(md2, index_entries=entries)
            check("resolve_all_links returns results for all unique links", len(all_results) >= 3)

            md3 = "Both [[fiqh]] and [[fiqh]] appear twice."
            deduped = link_resolver.resolve_all_links(md3, index_entries=entries)
            check("resolve_all_links deduplicates", len(deduped) == 1)

    print("\nVALIDATION PASSED — all missing link resolver checks passed.")


if __name__ == "__main__":
    print("Running missing link resolver tests...")
    run_tests()
