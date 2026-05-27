"""Tests for vault index — exact title, alias, and link resolution (Stage 4)."""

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

from engine.knowledge_weaving import vault_index  # noqa: E402


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


def _make_note(directory: Path, path: str, content: str) -> Path:
    note = directory / path
    note.parent.mkdir(parents=True, exist_ok=True)
    note.write_text(content, encoding="utf-8")
    return note


def run_tests() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        v = Path(tmp)

        _make_note(v, "02 Knowledge/Terms/Fiqh.md", """\
---
type: term
aliases:
  - fiqh
  - Islamic jurisprudence
  - فقه
tags:
  - knowledge/term
---

# Fiqh

Fiqh refers to Islamic legal understanding or jurisprudence.
""")
        _make_note(v, "02 Knowledge/Terms/Mihna.md", """\
---
type: term
aliases:
  - Miḥna
  - mihna
  - inquisition
tags:
  - knowledge/term
---

# Mihna

The Mihna was a period of religious inquisition in early Abbasid history.
""")
        _make_note(v, "01 Sources/The Flogged Imam.md", """\
---
type: source
---

# The Flogged Imam

A study of scholarly persecution in early Muslim polities.
""")

        with mock.patch("engine.knowledge_weaving.vault_index.vault_root", return_value=v):
            entries = vault_index.build_vault_index()

        check("vault index finds all notes", len(entries) == 3)
        titles = {e.title for e in entries}
        check("Fiqh note found", "Fiqh" in titles)
        check("Mihna note found", "Mihna" in titles)
        check("Source note found", "The Flogged Imam" in titles)

        fiqh = vault_index.find_note_by_title("Fiqh", entries)
        check("exact title lookup finds Fiqh", fiqh is not None)
        check("exact title lookup case-insensitive", vault_index.find_note_by_title("fiqh", entries) is not None)

        via_alias = vault_index.find_note_by_alias("Islamic jurisprudence", entries)
        check("alias lookup resolves 'Islamic jurisprudence' to Fiqh", via_alias is not None)
        check("alias-resolved note has correct title", via_alias is not None and via_alias.title == "Fiqh")

        via_arabic = vault_index.find_note_by_alias("فقه", entries)
        check("alias lookup resolves Arabic alias", via_arabic is not None)

        found, entry = vault_index.check_link_exists("Fiqh", entries)
        check("check_link_exists finds Fiqh", found)
        check("check_link_exists returns entry", entry is not None)

        found2, _ = vault_index.check_link_exists("fiqh", entries)
        check("check_link_exists is case-insensitive", found2)

        found3, entry3 = vault_index.check_link_exists("Islamic jurisprudence", entries)
        check("check_link_exists resolves via alias", found3)
        check("check_link_exists via alias returns correct entry", entry3 is not None and entry3.title == "Fiqh")

        not_found, _ = vault_index.check_link_exists("NonExistentNote", entries)
        check("check_link_exists returns False for missing note", not not_found)

        fiqh_entry = next(e for e in entries if e.title == "Fiqh")
        check("Fiqh entry has aliases", len(fiqh_entry.aliases) > 0)
        check("Fiqh entry has 'fiqh' alias", "fiqh" in fiqh_entry.aliases)

    print("\nVALIDATION PASSED — all vault index checks passed.")


if __name__ == "__main__":
    print("Running vault index tests...")
    run_tests()
