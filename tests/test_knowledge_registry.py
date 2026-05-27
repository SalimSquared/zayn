"""Tests for knowledge registry (Stage 5)."""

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

from engine.knowledge_weaving import knowledge_registry  # noqa: E402


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


def run_tests() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        reg_path = Path(tmp) / "knowledge_registry.json"

        with mock.patch.object(knowledge_registry, "REGISTRY_PATH", reg_path):
            result = knowledge_registry.get_canonical("fiqh")
            check("empty registry returns None", result is None)

            entry = knowledge_registry.register_note(
                title="Fiqh",
                path="02 Knowledge/Terms/Fiqh.md",
                note_type="term",
                aliases=["fiqh", "Islamic jurisprudence", "فقه"],
            )
            check("register_note returns entry", entry is not None)
            check("registered entry has canonical_title", entry["canonical_title"] == "Fiqh")

            found = knowledge_registry.get_canonical("fiqh")
            check("get_canonical finds by key", found is not None)
            check("get_canonical returns correct path", found["path"] == "02 Knowledge/Terms/Fiqh.md")  # type: ignore[index]

            via_alias = knowledge_registry.get_canonical("Islamic jurisprudence")
            check("get_canonical finds by alias", via_alias is not None)
            check("alias lookup returns same entry", via_alias["canonical_title"] == "Fiqh")  # type: ignore[index]

            via_arabic = knowledge_registry.get_canonical("فقه")
            check("get_canonical finds by Arabic alias", via_arabic is not None)

            via_upper = knowledge_registry.get_canonical("FIQH")
            check("get_canonical is case-insensitive", via_upper is not None)

            knowledge_registry.register_note(
                title="Mihna",
                path="02 Knowledge/Terms/Mihna.md",
                note_type="term",
                aliases=["mihna", "Miḥna"],
            )
            listing = knowledge_registry.list_registry()
            check("list_registry returns both entries", len(listing) == 2)

            knowledge_registry.register_note(
                title="Fiqh",
                path="02 Knowledge/Terms/Fiqh.md",
                note_type="term",
                aliases=["fiqh", "Islamic jurisprudence", "فقه", "Islamic law"],
            )
            found2 = knowledge_registry.get_canonical("Islamic law")
            check("updated aliases are searchable", found2 is not None)

    print("\nVALIDATION PASSED — all knowledge registry checks passed.")


if __name__ == "__main__":
    print("Running knowledge registry tests...")
    run_tests()
