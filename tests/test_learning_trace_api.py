"""Validation for miss list and drill queue API endpoints."""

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


def main() -> int:
    from fastapi.testclient import TestClient

    from engine.api.main import app
    from engine.db.schema import init_db
    from engine.db.repository import upsert_document

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    doc_id = "doc_learning_trace_api"
    init_db()
    upsert_document({
        "document_id": doc_id,
        "original_filename": "Learning Trace.pdf",
        "stored_pdf_path": str(Path(_TEST_DATA_DIR.name) / "doc.pdf"),
        "extracted_json_path": str(Path(_TEST_DATA_DIR.name) / "doc.json"),
        "parser": "pymupdf",
        "page_count": 1,
        "block_count": 1,
        "segment_count": 1,
    })
    client = TestClient(app)

    with mock.patch("engine.api.routes.workspace._mirror_trace_if_enabled", return_value=None):
        resp = client.get(f"/documents/{doc_id}/learning-traces")
        check("learning trace endpoint returns 200", resp.status_code == 200)
        check("initial weak points empty", resp.json()["weak_points"] == [])

        resp = client.post(
            f"/documents/{doc_id}/weak-points",
            json={
                "title": "Claim vs evidence",
                "description": "User needs to separate the claim from support.",
                "source_conversation_id": "conv_1",
                "source_message_ids": ["msg_1"],
                "mastery": "weak",
                "tags": ["source_check"],
            },
        )
        check("create weak point returns 200", resp.status_code == 200)
        body = resp.json()
        weak = body["weak_point"]
        check("weak point source is preserved", weak["source_message_ids"] == ["msg_1"])
        check("learning profile defaults in backend",
              weak["learning_profile"] in {"deep_learning", "academic_study"})

        resp = client.patch(
            f"/documents/{doc_id}/weak-points/{weak['id']}",
            json={"mastery": "improving"},
        )
        check("update weak point returns 200", resp.status_code == 200)
        check("weak point mastery updates", resp.json()["weak_point"]["mastery"] == "improving")

        resp = client.post(f"/documents/{doc_id}/weak-points/{weak['id']}/generate-drill")
        check("generate drill returns 200", resp.status_code == 200)
        drill = resp.json()["drill_item"]
        check("generated drill links weak point", drill["weak_point_id"] == weak["id"])

        resp = client.patch(
            f"/documents/{doc_id}/drill-items/{drill['id']}",
            json={"status": "mastered", "last_answer": "Claim is the point; evidence supports it."},
        )
        check("update drill returns 200", resp.status_code == 200)
        check("drill status updates", resp.json()["drill_item"]["status"] == "mastered")

        resp = client.delete(f"/documents/{doc_id}/weak-points/{weak['id']}")
        check("delete weak point returns 200", resp.status_code == 200)
        check("trace no longer has weak points", resp.json()["trace"]["weak_points"] == [])
        check("linked drill is removed", resp.json()["trace"]["drill_items"] == [])

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
