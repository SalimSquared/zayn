"""Validation for pasted-text document import/edit behavior."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))


def main() -> int:
    tmp_ctx = tempfile.TemporaryDirectory()
    os.environ["ZAYN_DATA_DIR"] = tmp_ctx.name

    from fastapi.testclient import TestClient

    from engine.api.main import app
    from engine.storage import document_store

    client = TestClient(app)
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    text = (
        "Tawhid is not only a doctrine. It organizes knowledge, worship, and social life.\n\n"
        "This paragraph should remain readable as a second block. Zayn should be able to discuss it."
    )
    resp = client.post("/documents/import-text", json={"title": "Tawhid Notes", "text": text})
    check("text import returns 200", resp.status_code == 200)
    body = resp.json() if resp.status_code == 200 else {}
    document_id = body.get("document_id", "")
    check("text import returns document id", bool(document_id))
    check("source kind is text", body.get("source_kind") == "text")
    check("parser is pasted_text", body.get("parser") == "pasted_text")
    check("segments were generated", (body.get("segment_count") or 0) >= 2)

    stored = document_store.resolve_repo_path(body.get("stored_pdf_path", "missing"))
    extracted = document_store.resolve_repo_path(body.get("extracted_json_path", "missing"))
    check("original text stored locally", stored.exists() and stored.suffix == ".txt")
    check("extracted JSON stored locally", extracted.exists())

    resp = client.get("/documents")
    docs = resp.json() if resp.status_code == 200 else []
    check("text document appears in library", any(d.get("document_id") == document_id for d in docs))

    resp = client.get(f"/documents/{document_id}/segments")
    seg_body = resp.json() if resp.status_code == 200 else {}
    segments = seg_body.get("segments", [])
    check("segments endpoint returns text segments", resp.status_code == 200 and len(segments) >= 2)
    first_segment_id = segments[0]["id"] if segments else ""
    check("segment lookup works for text docs", document_store.find_segment(document_id, first_segment_id) is not None)

    markdown_text = (
        "# Gemini Summary\n\n"
        "**Main point:** Tawhid organizes knowledge.\n"
        "→ Review this later\n"
        "- *Key term*: worldview\n"
        "| Term | Meaning |\n| --- | --- |\n| bay'a | allegiance |\n"
    )
    resp = client.post("/documents/import-text", json={"title": "Formatted Chat", "text": markdown_text})
    md_doc = resp.json() if resp.status_code == 200 else {}
    md_id = md_doc.get("document_id", "")
    resp = client.get(f"/documents/{md_id}/segments")
    md_segments = (resp.json() if resp.status_code == 200 else {}).get("segments", [])
    joined_display = " ".join(s.get("display_text", "") for s in md_segments)
    joined_tts = " ".join(s.get("clean_tts_text", "") for s in md_segments)
    check("formatted pasted text imports", bool(md_id) and len(md_segments) >= 4)
    check("markdown heading marker removed", "# Gemini" not in joined_display and "Gemini Summary" in joined_display)
    check("bold/italic markers removed", "**" not in joined_display and "*" not in joined_display)
    check("arrow symbol removed from display and TTS", "→" not in joined_display and "→" not in joined_tts)
    check("table pipes removed from display", "|" not in joined_display and "bay'a - allegiance" in joined_display)
    client.delete(f"/documents/{md_id}")

    resp = client.get(f"/documents/{document_id}/text")
    source = resp.json() if resp.status_code == 200 else {}
    check("source text can be loaded for editing", source.get("text") == text)

    resp = client.post(f"/documents/{document_id}/reprocess", json={"parser": "pymupdf"})
    check("text document reprocess returns helpful 400", resp.status_code == 400)
    check("text document reprocess suggests edit flow",
          "Edit Text" in str((resp.json() if resp.status_code == 400 else {}).get("detail", "")))

    resp = client.get(f"/documents/{document_id}/preview/page/1")
    check("text document page preview returns 400", resp.status_code == 400)

    updated_text = text + "\n\nA new edited paragraph is now part of the source."
    resp = client.patch(
        f"/documents/{document_id}/text",
        json={"title": "Edited Tawhid Notes", "text": updated_text},
    )
    updated = resp.json() if resp.status_code == 200 else {}
    check("text source update returns 200", resp.status_code == 200)
    check("updated title preserved", updated.get("original_filename") == "Edited Tawhid Notes.txt")
    check("updated source still text", updated.get("source_kind") == "text")

    resp = client.get(f"/documents/{document_id}/segments")
    updated_segments = (resp.json() if resp.status_code == 200 else {}).get("segments", [])
    check("updated text appears in segments",
          any("edited paragraph" in s.get("display_text", "") for s in updated_segments))

    resp = client.delete(f"/documents/{document_id}")
    check("text document can be deleted", resp.status_code == 200)
    check("stored text removed", not stored.exists())

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} checks failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
