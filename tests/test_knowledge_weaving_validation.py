"""Knowledge Weaving path and plan validation tests."""

from __future__ import annotations

import sys
import tempfile
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parents[1]))

from engine.knowledge_weaving.models import WeaveDestination, WeaveNotePlan  # noqa: E402
from engine.knowledge_weaving.validation import absolute_destination, validate_plan  # noqa: E402


def _settings(vault: Path) -> dict:
    return {"exports": {"obsidian_vault_path": str(vault), "write_to_obsidian": True}}


def main() -> int:
    with tempfile.TemporaryDirectory() as tmp:
        vault = Path(tmp) / "Vault"
        vault.mkdir()
        with mock.patch("engine.knowledge_weaving.vault_index.get_settings", return_value=_settings(vault)):
            plan = WeaveNotePlan(
                note_type="source_glossary",
                title="Glossary",
                destination=WeaveDestination(
                    scope="document",
                    folder="Glossaries",
                    path="Documents/Source/Glossaries/Glossary.md",
                ),
                markdown="# Glossary\n",
            )
            result = validate_plan(plan, set())
            assert result.ok
            assert str(absolute_destination(plan.destination.path)).startswith(str(vault.resolve()))

            unsafe = plan.model_copy(deep=True)
            unsafe.destination.path = "../secret.md"
            bad = validate_plan(unsafe, set())
            assert not bad.ok
            assert any("safe" in err.lower() for err in bad.errors)
    print("  PASS  Knowledge Weaving validation blocks unsafe paths.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
