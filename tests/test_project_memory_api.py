"""Validation for project memory proposals and Working Memory sync."""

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
    from engine.projects import service
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file
    from engine.storage import conversation_store

    vault = Path(tmp_ctx.name) / "Vault"
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = True
    settings["exports"]["obsidian_vault_path"] = str(vault)
    save_settings_file(settings)

    project = service.create_project("Memory Project")
    conversation = conversation_store.create_project_conversation(project.project_id)
    conversation_store.append_message(
        conversation_store.project_scope_id(project.project_id),
        conversation["id"],
        role="user",
        content="Remember this for the project: legal rulings can become politically dangerous.",
        scope="project",
        project_id=project.project_id,
    )
    conversation_store.append_message(
        conversation_store.project_scope_id(project.project_id),
        conversation["id"],
        role="assistant",
        content="The key pattern shows that legal authority and political legitimacy are entangled.",
        scope="project",
        project_id=project.project_id,
    )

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
    check("proposal from conversation created", proposed.status_code == 200 and proposal.get("items"))

    listed = client.get(f"/projects/{project.project_id}/memory/proposals")
    check("proposal listed", listed.status_code == 200 and len(listed.json().get("proposals", [])) == 1)

    accepted = client.post(
        f"/projects/{project.project_id}/memory/proposals/{proposal.get('proposal_id')}/accept"
    )
    check("proposal accepted", accepted.status_code == 200 and accepted.json().get("created_memory"))

    memory = client.get(f"/projects/{project.project_id}/memory")
    check("accepted memory listed", memory.status_code == 200 and len(memory.json().get("memory", [])) >= 1)

    working_memory = (vault / project.working_memory_path).read_text(encoding="utf-8")
    check("Working Memory.md synced", "politically dangerous" in working_memory or "political legitimacy" in working_memory)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
