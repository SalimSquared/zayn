"""Knowledge Weaving deterministic markdown cleanup tests."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))

from engine.knowledge_weaving.note_cleaner import clean_chat_residue  # noqa: E402


def main() -> int:
    text = """Sure.

### Qaḍāʾ

Judgeship; the office of a judge.

Anything else you want unpacked from the passage?
"""
    cleaned = clean_chat_residue(text)
    assert "Sure" not in cleaned
    assert "Anything else" not in cleaned
    assert "Qaḍāʾ" in cleaned
    assert "Judgeship" in cleaned
    print("  PASS  Knowledge Weaving cleaner removes chat residue and preserves terms.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
