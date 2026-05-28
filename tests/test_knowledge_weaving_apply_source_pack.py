"""Tests for Knowledge Weaving apply flow with source pack structure."""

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
    WeaveMissingNotePlan,
    WeaveNotePlan,
    WeaveValidationResult,
)


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


def _make_plan(
    *,
    title: str = "Religion-State Fusion Under the Umayyads",
    note_type: str = "source_note",
    folder: str = "Notes",
    source_folder: str = "The Foundation - Why a Divorce Ruling Could Get You Killed",
    missing_plans: list | None = None,
) -> tuple[str, dict]:
    dest_path = f"01 Sources/{source_folder}/{folder}/{title}.md"
    plan = WeaveNotePlan(
        note_type=note_type,
        note_type_reason="test",
        title=title,
        destination=WeaveDestination(scope="document", folder=folder, path=dest_path),
        markdown=(
            f"---\ntype: note\ncreated_by: Zayn\nsource: {source_folder}\n---\n\n"
            f"# {title}\n\nThe caliph exercised authority through [[Fiqh]] and [[Bay'a]].\n\n"
            f"Source: [[{source_folder}]]\n"
        ),
        missing_note_plans=missing_plans or [],
    )
    pid = obsidian_writer.plan_id()
    payload = {
        "plan_id": pid,
        "request": {},
        "document": {
            "original_filename": "The Foundation_ Why a Divorce Ruling Could Get You Killed.pdf",
            "document_id": "doc_foundation_001",
        },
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
            mock.patch("engine.storage.obsidian_workspace.get_settings", return_value=settings),
            mock.patch("engine.knowledge_weaving.knowledge_registry.DATA_DIR", tmp_path),
        ):
            from engine.knowledge_weaving import service

            # Plan 1: source-local note goes into Notes/
            pid, payload = _make_plan()
            obsidian_writer.save_plan(pid, payload)
            req = ApplyWeaveRequest(plan_id=pid, apply_mode="create_note")
            resp = service.apply_weave_plan(req)
            check("source-local note apply returns ok", resp.status == "ok")
            note_path = Path(resp.created_files[0])
            check("source-local note created", note_path.exists())
            check("source-local note under 01 Sources", "01 Sources" in str(note_path))
            check("source-local note under Notes/", "Notes" in str(note_path))

            # Companion folder also created
            source_folder = vault_dir / "01 Sources" / "The Foundation - Why a Divorce Ruling Could Get You Killed"
            check("source pack companion folder created", source_folder.exists())
            source_hub = source_folder / f"{source_folder.name}.md"
            check("source hub created inside companion folder", source_hub.exists())

            # Plan 2: glossary goes into Glossaries/
            pid2, payload2 = _make_plan(
                title="Glossary - Scholarly Persecution Terms",
                note_type="source_glossary",
                folder="Glossaries",
            )
            obsidian_writer.save_plan(pid2, payload2)
            req2 = ApplyWeaveRequest(plan_id=pid2, apply_mode="create_note")
            resp2 = service.apply_weave_plan(req2)
            glossary_path = Path(resp2.created_files[0])
            check("glossary goes into Glossaries/", "Glossaries" in str(glossary_path))

            # Plan 3: universal term goes into 02 Knowledge/Terms/
            pid3, payload3 = _make_plan(
                title="Fiqh",
                note_type="term_note",
                folder="Terms",
                source_folder="The Foundation - Why a Divorce Ruling Could Get You Killed",
                missing_plans=[
                    WeaveMissingNotePlan(
                        title="Fiqh",
                        note_type="term",
                        scope="global",
                        path="02 Knowledge/Terms/Fiqh.md",
                    ).model_dump()
                ],
            )
            # Override destination for universal note
            payload3["plan"]["destination"] = {
                "scope": "knowledge",
                "folder": "Terms",
                "path": "02 Knowledge/Terms/Religion-State Fusion.md",
            }
            obsidian_writer.save_plan(pid3, payload3)
            req3 = ApplyWeaveRequest(
                plan_id=pid3,
                apply_mode="create_note",
                missing_link_actions={"Fiqh": "create_seed_note"},
            )
            resp3 = service.apply_weave_plan(req3)
            check("universal note apply returns ok", resp3.status == "ok")

            # Fiqh seed note created in 02 Knowledge/Terms/
            fiqh_path = vault_dir / "02 Knowledge" / "Terms" / "Fiqh.md"
            check("Fiqh seed note created in 02 Knowledge/Terms/", fiqh_path.exists())
            check("Fiqh seed note has created_seed_notes in response", len(resp3.created_seed_notes) >= 1)

            fiqh_content = fiqh_path.read_text(encoding="utf-8")
            check("Fiqh seed note has no .pdf in source link", ".pdf" not in fiqh_content)
            check("Fiqh seed note uses clean source title", "The Foundation - Why a Divorce Ruling" in fiqh_content)

            # Source hub Knowledge Links updated when seed note created
            hub_content = source_hub.read_text(encoding="utf-8")
            check("source hub Knowledge Links updated with Fiqh", "[[Fiqh]]" in hub_content)

            # Idempotency: second apply returns already_applied
            resp3b = service.apply_weave_plan(req3)
            check("second apply returns already_applied", resp3b.already_applied)

    print("\nVALIDATION PASSED — all apply source pack checks passed.")


if __name__ == "__main__":
    print("Running Knowledge Weaving apply source pack tests...")
    run_tests()
