"""Tests for weave apply idempotency (Stage 1)."""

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

from engine.knowledge_weaving import obsidian_writer  # noqa: E402
from engine.knowledge_weaving.models import (  # noqa: E402
    ApplyWeaveRequest,
    WeaveDestination,
    WeaveNotePlan,
    WeaveValidationResult,
)


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


def _make_plan(title: str = "Test Note") -> tuple[str, dict]:
    plan = WeaveNotePlan(
        note_type="concept_note",
        note_type_reason="test",
        title=title,
        destination=WeaveDestination(
            scope="knowledge",
            folder="Concepts",
            path=f"02 Knowledge/Concepts/{title}.md",
        ),
        markdown=f"# {title}\n\n---\ntype: concept\ncreated_by: Zayn\nsource: Test Source\n---\n\nContent.",
        confidence="high",
    )
    pid = obsidian_writer.plan_id()
    payload = {
        "plan_id": pid,
        "request": {},
        "document": {"original_filename": "Test Source.pdf", "document_id": "doc_test"},
        "plan": plan.model_dump(),
        "validation": WeaveValidationResult(ok=True).model_dump(),
        "candidate_notes": [],
    }
    return pid, payload


def run_tests() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        plans_dir = tmp_path / "plans"
        plans_dir.mkdir()
        vault_dir = tmp_path / "vault"
        vault_dir.mkdir()

        settings = {
            "exports": {
                "write_to_obsidian": True,
                "obsidian_vault_path": str(vault_dir),
            }
        }

        with (
            mock.patch.object(obsidian_writer, "PLANS_DIR", plans_dir),
            mock.patch("engine.knowledge_weaving.validation.vault_root", return_value=vault_dir),
            mock.patch("engine.knowledge_weaving.service.vault_root", return_value=vault_dir),
            mock.patch("engine.storage.obsidian_workspace.ensure_document_workspace", return_value=None),
            mock.patch("engine.storage.obsidian_workspace.get_settings", return_value=settings),
        ):
            from engine.knowledge_weaving import service

            pid, payload = _make_plan()
            obsidian_writer.save_plan(pid, payload)

            req = ApplyWeaveRequest(plan_id=pid, apply_mode="create_note")
            resp1 = service.apply_weave_plan(req)

            check("first apply returns ok status", resp1.status == "ok")
            check("first apply creates a file", len(resp1.created_files) == 1)
            check("first apply has already_applied=False", not resp1.already_applied)

            note_path = Path(resp1.created_files[0])
            check("note file was actually created", note_path.exists())

            resp2 = service.apply_weave_plan(req)
            check("second apply returns already_applied", resp2.already_applied)
            check("second apply status is already_applied", resp2.status == "already_applied")

            md_files = list(vault_dir.rglob("*.md"))
            check("no duplicate note created on second apply", len(md_files) == 1)

            req_queue = ApplyWeaveRequest(plan_id=pid, apply_mode="queue_only")
            with mock.patch.object(obsidian_writer, "QUEUE_PATH", tmp_path / "queue.json"):
                resp_q = service.apply_weave_plan(req_queue)
            check("queue_only mode bypasses idempotency check", resp_q.queued)

    print("\nVALIDATION PASSED — all idempotency checks passed.")


if __name__ == "__main__":
    print("Running weave apply idempotency tests...")
    run_tests()
