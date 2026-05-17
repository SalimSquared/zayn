"""Validation for the document filter API (in-process, FastAPI TestClient).

Exercises GET/POST /documents/{id}/filters, the include_skipped segments query,
and TTS rejection of skipped segments — against the synthetic fixture PDF. No
Chatterbox generation is triggered. Run from the repo root:

    python3.11 tests/test_document_filters_api.py
"""

from __future__ import annotations

import sys
import os
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))

FIXTURE = REPO_ROOT / "tests" / "fixtures" / "pdfs" / "simple_two_page_test.pdf"


def main() -> int:
    if not FIXTURE.exists():
        print(f"Fixture missing: {FIXTURE}")
        print("Generate it: python3.11 tests/fixtures/make_simple_pdf.py")
        return 1
    try:
        from fastapi.testclient import TestClient
    except Exception as exc:  # noqa: BLE001
        print(f"Cannot import FastAPI TestClient: {exc}")
        print("Install the test dependency: pip3.11 install httpx")
        return 1

    tmp_ctx = tempfile.TemporaryDirectory()
    os.environ["ZAYN_DATA_DIR"] = tmp_ctx.name

    from engine.api.main import app

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    client = TestClient(app)

    # Import the fixture.
    resp = client.post(
        "/documents/import",
        files={"file": (FIXTURE.name, FIXTURE.read_bytes(), "application/pdf")})
    document_id = resp.json()["document_id"]
    base_segments = client.get(
        f"/documents/{document_id}/segments").json()["segments"]
    base_count = len(base_segments)
    check("fixture imported with segments", base_count > 0)

    # Default filter settings.
    resp = client.get(f"/documents/{document_id}/filters")
    check("GET /filters returns 200", resp.status_code == 200)
    settings = resp.json().get("settings", {})
    check("default reading_area is disabled",
          settings.get("reading_area", {}).get("enabled") is False)

    # Apply a Reading Area crop that should drop the header + footer blocks.
    resp = client.post(
        f"/documents/{document_id}/filters",
        json={
            "reading_area": {
                "enabled": True, "top_percent": 12, "bottom_percent": 10,
            },
        })
    check("POST /filters returns 200", resp.status_code == 200)
    body = resp.json()
    check("POST /filters status is ok", body.get("status") == "ok")
    check("reading_area crop skipped some segments",
          body.get("skipped_segment_count", 0) >= 2)
    check("segment_count_after is below before",
          body.get("segment_count_after", base_count) < base_count)
    check("skip_reasons reports outside_reading_area",
          body.get("skip_reasons", {}).get("outside_reading_area", 0) >= 2)
    check("returned visible segments match segment_count_after",
          len(body.get("segments", [])) == body.get("segment_count_after"))

    # GET /segments now hides skipped segments by default.
    visible = client.get(
        f"/documents/{document_id}/segments").json()["segments"]
    check("GET /segments hides skipped segments by default",
          len(visible) == body["segment_count_after"])

    # include_skipped=true returns the full set again.
    full = client.get(
        f"/documents/{document_id}/segments?include_skipped=true"
    ).json()["segments"]
    check("include_skipped=true returns every segment",
          len(full) == base_count)

    # original_text is preserved through filtering.
    base_by_id = {s["id"]: s["original_text"] for s in base_segments}
    check("original_text preserved for every segment",
          all(s["original_text"] == base_by_id.get(s["id"]) for s in full))

    # Arabic survives in the stored segments.
    check("Arabic text still present after filtering",
          any(any("؀" <= ch <= "ۿ" for ch in s["original_text"]) for s in full))

    # TTS must reject a skipped segment with HTTP 400.
    skipped = next((s for s in full if s.get("is_skipped")), None)
    check("at least one skipped segment exists", skipped is not None)
    if skipped is not None:
        resp = client.post(
            f"/tts/segments/{document_id}/{skipped['id']}")
        check("TTS on a skipped segment returns 400",
              resp.status_code == 400)

    # GET /filters now echoes the saved settings.
    saved = client.get(f"/documents/{document_id}/filters").json()["settings"]
    check("saved reading_area settings persisted",
          saved.get("reading_area", {}).get("enabled") is True
          and saved.get("reading_area", {}).get("top_percent") == 12)

    print()
    failed = [n for n, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
