"""Validation for engine/filters/text_filters.py.

Run from the repo root:

    python3.11 tests/test_text_filters.py
"""

from __future__ import annotations

import sys
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))

from engine.filters.text_filters import clean_text  # noqa: E402

ALL_OFF = {
    "remove_round_brackets": False,
    "remove_square_brackets": False,
    "remove_curly_brackets": False,
    "remove_urls": False,
    "remove_citations": False,
    "remove_repeated_whitespace": True,
    "skip_empty_segments": True,
}


def opts(**overrides: bool) -> dict:
    merged = dict(ALL_OFF)
    merged.update(overrides)
    return merged


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    # URLs
    check(
        "remove_urls strips http(s) and www links",
        clean_text(
            "See https://example.com/page and www.test.org now.",
            opts(remove_urls=True),
        )
        == "See and now.",
    )
    check(
        "remove_urls off leaves the URL",
        "https://example.com" in clean_text(
            "Visit https://example.com today.", opts()),
    )

    # Brackets
    check(
        "remove_round_brackets strips (...)",
        clean_text("Glucose (a sugar) is fuel.", opts(remove_round_brackets=True))
        == "Glucose is fuel.",
    )
    check(
        "remove_square_brackets strips [...]",
        clean_text("Water [H2O] flows.", opts(remove_square_brackets=True))
        == "Water flows.",
    )
    check(
        "remove_curly_brackets strips {...}",
        clean_text("Set {a, b} here.", opts(remove_curly_brackets=True))
        == "Set here.",
    )
    check(
        "round brackets preserved when filter is off",
        clean_text("Glucose (a sugar) is fuel.", opts())
        == "Glucose (a sugar) is fuel.",
    )

    # Citations
    check(
        "remove_citations strips numeric [12] / [1, 2]",
        clean_text(
            "This is known [12] and also [1, 2] elsewhere.",
            opts(remove_citations=True),
        )
        == "This is known and also elsewhere.",
    )
    check(
        "remove_citations strips (Author, year) forms",
        clean_text(
            "It was shown (Smith, 2020) and (Smith et al., 2019).",
            opts(remove_citations=True),
        )
        == "It was shown and .",
    )
    check(
        "remove_citations keeps ordinary parentheses",
        clean_text(
            "The cell (its membrane) holds.", opts(remove_citations=True))
        == "The cell (its membrane) holds.",
    )

    # Whitespace
    check(
        "remove_repeated_whitespace collapses runs",
        clean_text("too    many     spaces", opts(remove_repeated_whitespace=True))
        == "too many spaces",
    )

    # Arabic must survive untouched
    arabic = "كان الصباح هادئًا، وكانت الشوارع تلمع بعد المطر."
    check(
        "Arabic text is preserved with URL filter on",
        clean_text(arabic, opts(remove_urls=True)) == arabic,
    )
    check(
        "Arabic preserved alongside a removed URL",
        clean_text(f"{arabic} https://x.com", opts(remove_urls=True)) == arabic,
    )

    print()
    failed = [n for n, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
