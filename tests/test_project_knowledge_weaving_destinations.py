"""Validation for project-aware Knowledge Weaving destinations."""

from __future__ import annotations

import copy
import json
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
    from engine.db.repository import upsert_document
    from engine.db.schema import init_db
    from engine.knowledge_weaving import deepseek_client
    from engine.projects import service
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file
    from engine.storage import conversation_store

    vault = Path(tmp_ctx.name) / "Vault"
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = True
    settings["exports"]["obsidian_vault_path"] = str(vault)
    settings["knowledge_weaving"]["enabled"] = True
    save_settings_file(settings)
    init_db()

    extracted = Path(tmp_ctx.name) / "source.json"
    extracted.write_text(json.dumps({"segments": [{"id": "seg_1", "page_number": 1, "original_text": "Fiqh and authority.", "is_skipped": False}]}), encoding="utf-8")
    upsert_document({
        "document_id": "doc_weave",
        "original_filename": "Weave Source.pdf",
        "stored_pdf_path": str(Path(tmp_ctx.name) / "weave.pdf"),
        "extracted_json_path": str(extracted),
        "parser": "pymupdf",
        "page_count": 1,
        "block_count": 1,
        "segment_count": 1,
    })
    project = service.create_project("Weave Project")
    project = service.link_document(project.project_id, "doc_weave")
    conversation = conversation_store.create_project_conversation(project.project_id, active_document_id="doc_weave")
    assistant = conversation_store.append_message(
        conversation_store.project_scope_id(project.project_id),
        conversation["id"],
        role="assistant",
        content="Fiqh is a reusable concept in this project.",
        scope="project",
        project_id=project.project_id,
    )

    deepseek_client.is_configured = lambda: True  # type: ignore[assignment]

    async def fake_generate_json(_system: str, _user: str) -> dict:
        return {
            "note_type": "conversation_distillation",
            "note_type_reason": "test",
            "title": "Project Weave Note",
            "markdown": "# Project Weave Note\n\n[[Fiqh]] matters here.",
            "confidence": "medium",
        }

    deepseek_client.generate_json = fake_generate_json  # type: ignore[assignment]
    client = TestClient(app)
    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    preview = client.post("/knowledge-weaving/preview", json={
        "project_id": project.project_id,
        "active_document_id": "doc_weave",
        "document_id": "doc_weave",
        "conversation_id": conversation["id"],
        "message_id": assistant["id"],
        "destination_hint": "project_synthesis",
    })
    body = preview.json() if preview.status_code == 200 else {}
    check("project synthesis destination", preview.status_code == 200 and f"{project.vault_path}/Syntheses/" in body.get("destination_path", ""))

    applied = client.post("/knowledge-weaving/apply", json={"plan_id": body.get("plan_id"), "apply_mode": "create_note"})
    check("project weave apply creates note", applied.status_code == 200 and applied.json().get("created_files"))

    preview2 = client.post("/knowledge-weaving/preview", json={
        "project_id": project.project_id,
        "active_document_id": "doc_weave",
        "document_id": "doc_weave",
        "conversation_id": conversation["id"],
        "message_id": assistant["id"],
        "destination_hint": "project_source_note",
    })
    check("source-local destination", preview2.status_code == 200 and "/Sources/" in preview2.json().get("destination_path", "") and "/Notes/" in preview2.json().get("destination_path", ""))

    preview3 = client.post("/knowledge-weaving/preview", json={
        "project_id": project.project_id,
        "conversation_id": conversation["id"],
        "message_id": assistant["id"],
        "destination_hint": "universal_knowledge",
    })
    check("universal destination", preview3.status_code == 200 and preview3.json().get("destination_path", "").startswith("02 Knowledge/"))

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
