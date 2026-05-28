"""Tests for clean_source_title() normalization helper."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.storage.obsidian_workspace import clean_source_title, safe_filename  # noqa: E402


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


def run_tests() -> None:
    # Basic .pdf stripping
    check("strips .pdf extension", clean_source_title("My Document.pdf") == "My Document")
    check("strips .PDF extension (case-insensitive)", clean_source_title("My Document.PDF") == "My Document")
    check("strips .epub extension", clean_source_title("My Book.epub") == "My Book")
    check("strips .docx extension", clean_source_title("My Report.docx") == "My Report")
    check("strips .txt extension", clean_source_title("my notes.txt") == "my notes")

    # Underscore to separator conversion
    check(
        "underscore-space becomes dash separator",
        clean_source_title("The Foundation_ Why a Divorce Ruling Could Get You Killed.pdf")
        == "The Foundation - Why a Divorce Ruling Could Get You Killed",
    )
    check(
        "plain underscores become spaces",
        clean_source_title("some_file_name_v2.pdf") == "some file name v2",
    )
    check("Al Tawhid stays clean", clean_source_title("Al Tawhid.pdf") == "Al Tawhid")

    # Whitespace normalization
    check("trims leading/trailing whitespace", clean_source_title("  My Book.pdf  ") == "My Book")
    check("collapses internal spaces", clean_source_title("My  Book.pdf") == "My Book")

    # No extension — passes through
    check("no extension is preserved as-is", clean_source_title("Clean Title") == "Clean Title")

    # Empty / fallback
    check("empty string returns Untitled", clean_source_title("") == "Untitled")
    check(".pdf-only returns Untitled", clean_source_title(".pdf") == "Untitled")

    # safe_filename on clean title should not change a reasonable title
    result = safe_filename(clean_source_title("The Foundation_ Why a Divorce Ruling Could Get You Killed.pdf"))
    check("safe_filename on clean title has no .pdf", ".pdf" not in result)
    check("safe_filename on clean title is reasonable length", 5 < len(result) < 91)

    # Path safety — no traversal
    dangerous = clean_source_title("../../../etc/passwd.pdf")
    check("path traversal stripped by safe_filename", "/" not in safe_filename(dangerous))

    print("\nVALIDATION PASSED — all source title normalization checks passed.")


if __name__ == "__main__":
    print("Running source title normalization tests...")
    run_tests()
