"""Validation for optional LLM-refined project memory proposals."""

from __future__ import annotations

import copy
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
    from engine.knowledge_weaving import deepseek_client
    from engine.projects import service
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file
    from engine.storage import conversation_store

    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = False
    save_settings_file(settings)
    project = service.create_project("LLM Memory Project")
    conversation = conversation_store.create_project_conversation(project.project_id)
    conversation_store.append_message(
        conversation_store.project_scope_id(project.project_id),
        conversation["id"],
        role="assistant",
        content="The central claim is that legal rulings can threaten legitimacy.",
        scope="project",
        project_id=project.project_id,
    )

    deepseek_client.is_configured = lambda: True  # type: ignore[assignment]

    async def fake_generate_json(_system: str, _user: str) -> dict:
        return {
            "summary": "Refined proposal",
            "items": [
                {
                    "type": "claim",
                    "content": "Legal rulings can threaten political legitimacy.",
                    "confidence": "medium",
                    "status": "tentative",
                    "reason": "Project-level claim from the conversation.",
                    "source_refs": [],
                }
            ],
        }

    deepseek_client.generate_json = fake_generate_json  # type: ignore[assignment]
    client = TestClient(app)
    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    proposed = client.post(
        f"/projects/{project.project_id}/memory/proposals/from-conversation",
        params={"conversation_id": conversation["id"]},
    )
    proposal = proposed.json().get("proposal", {}) if proposed.status_code == 200 else {}
    check("LLM proposal endpoint", proposed.status_code == 200 and proposal.get("items"))
    check("proposal marked llm refined", proposal.get("generation_method") == "llm_refined")
    check("proposal content preserved", "political legitimacy" in proposal["items"][0]["content"])

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
