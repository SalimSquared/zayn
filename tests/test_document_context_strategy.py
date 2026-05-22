"""Validation for coverage-aware assistant document context."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name


def _segment(segment_id: str, page: int, text: str) -> dict:
    return {
        "id": segment_id,
        "page_number": page,
        "block_id": f"b{page}",
        "segment_index": 0,
        "original_text": text,
        "display_text": text,
        "clean_tts_text": text,
        "language": "en",
        "is_skipped": False,
        "skip_reason": None,
    }


def main() -> int:
    from engine.assistant.document_context import (
        build_document_context,
        build_document_map,
        choose_document_context_strategy,
        get_document_coverage,
        is_low_information_context,
    )
    from engine.storage import document_store

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    document_id = "doc_context_test"
    pdf_path = Path(_TEST_DATA_DIR.name) / "context.pdf"
    pdf_path.write_bytes(b"%PDF-1.4\n% test placeholder\n")
    manifest = document_store.create_section_manifest(
        document_id=document_id,
        original_filename="context.pdf",
        stored_pdf_path=str(pdf_path),
        page_count=70,
        parser="pymupdf",
        section_size_pages=25,
    )
    section_1 = manifest["sections"][0]
    parsed_1 = {
        "document": {"title": "Context Test", "page_count": 70, "parser": "pymupdf"},
        "pages": [{"page_number": 1, "blocks": []}],
        "segments": [
            _segment("title_1", 1, "Copyright 2024 Publisher ISBN all rights reserved."),
            _segment("title_2", 1, "Table of contents"),
        ],
    }
    path_1 = document_store.save_section_json(document_id, section_1, parsed_1)
    section_1.update({
        "status": "ready",
        "parser": "pymupdf",
        "segment_count": 2,
        "extracted_json_path": document_store.repo_relative(path_1),
    })
    section_2 = manifest["sections"][1]
    parsed_2 = {
        "document": {"title": "Context Test", "page_count": 70, "parser": "pymupdf"},
        "pages": [{"page_number": 26, "blocks": []}],
        "segments": [
            _segment(
                "content_1",
                26,
                "The main argument explains how learning systems should connect evidence, practice, and reflection across a whole programme.",
            ),
            _segment(
                "content_2",
                27,
                "A useful reader should show structure across sections instead of treating the first page as the entire document.",
            ),
        ],
    }
    path_2 = document_store.save_section_json(document_id, section_2, parsed_2)
    section_2.update({
        "status": "ready",
        "parser": "pymupdf",
        "segment_count": 2,
        "extracted_json_path": document_store.repo_relative(path_2),
    })
    document_store.save_section_manifest(document_id, manifest)
    document_store.add_manifest_entry(document_id, {
        "document_id": document_id,
        "original_filename": "context.pdf",
        "stored_pdf_path": str(pdf_path),
        "extracted_json_path": document_store.repo_relative(document_store.sectioned_manifest_path(document_id)),
        "page_count": 70,
        "block_count": 0,
        "segment_count": 4,
        "parser": "pymupdf",
        "created_at": document_store.utc_now_iso(),
    })

    coverage = get_document_coverage(document_id)
    check("coverage counts parsed pages", coverage["parsed_page_count"] == 50)
    check("coverage knows document is incomplete", coverage["is_fully_parsed"] is False)
    check("first content section skips front matter", coverage["first_content_section"]["section_id"] == "section_0002")
    check("title page context is low information", is_low_information_context(parsed_1["segments"]))

    strategy = choose_document_context_strategy("What is this document about?", document_id)
    check("broad question chooses whole document", strategy["strategy"] == "whole_document")

    doc_map = build_document_map(document_id)
    check("document map includes ready sections", len(doc_map["sections"]) == 2)
    context = build_document_context(
        document_id=document_id,
        question="What is this document about?",
    )
    check("whole document context includes substantive section", "learning systems" in context.context_text)
    check("context trace can report section summaries", context.section_summary_count == 2)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
