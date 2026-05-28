"""End-to-end test for the Fiqh example with clean source pack structure."""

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
from engine.storage.obsidian_workspace import clean_source_title  # noqa: E402
from engine.knowledge_weaving.vault_index import document_folder_title  # noqa: E402


def check(label: str, condition: bool) -> None:
    status = "PASS" if condition else "FAIL"
    print(f"  {status}  {label}")
    if not condition:
        raise AssertionError(label)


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

        # The raw filename as it comes from the PDF import
        raw_filename = "The Foundation_ Why a Divorce Ruling Could Get You Killed.pdf"
        document = {
            "document_id": "doc_foundation_fiqh",
            "original_filename": raw_filename,
        }

        # Stage 1: title normalization
        clean = clean_source_title(raw_filename)
        check("clean title strips .pdf", ".pdf" not in clean)
        check("clean title normalizes underscore-space", "Foundation - Why" in clean)
        folder_title = document_folder_title(document)
        check("folder_title matches clean title", folder_title == clean)

        with (
            mock.patch.object(obsidian_writer, "PLANS_DIR", plans_dir),
            mock.patch("engine.knowledge_weaving.validation.vault_root", return_value=vault_dir),
            mock.patch("engine.knowledge_weaving.service.vault_root", return_value=vault_dir),
            mock.patch("engine.storage.obsidian_workspace.get_settings", return_value=settings),
            mock.patch("engine.knowledge_weaving.knowledge_registry.DATA_DIR", tmp_path),
        ):
            from engine.knowledge_weaving import service

            # Simulated note: "The caliph was the imam of the community, and his authority was a matter of [[fiqh]]."
            source_note_content = (
                "The caliph was the imam of the community, and his authority was a matter of [[fiqh]].\n"
                "The [[Bay'a]] ceremony was the ritual that grounded this relationship in [[fiqh]]."
            )
            plan = WeaveNotePlan(
                note_type="source_note",
                note_type_reason="test",
                title="Caliphal Authority and Fiqh",
                destination=WeaveDestination(
                    scope="document",
                    folder="Notes",
                    path=f"01 Sources/{folder_title}/Notes/Caliphal Authority and Fiqh.md",
                ),
                markdown=(
                    f"---\ntype: note\ncreated_by: Zayn\nsource: {clean}\n---\n\n"
                    f"# Caliphal Authority and Fiqh\n\n{source_note_content}\n\n"
                    f"Source: [[{clean}]]\n"
                ),
                missing_note_plans=[
                    WeaveMissingNotePlan(
                        title="Fiqh",
                        note_type="term",
                        scope="global",
                        path="02 Knowledge/Terms/Fiqh.md",
                        aliases=["fiqh", "Islamic jurisprudence"],
                    ),
                ],
            )

            pid = obsidian_writer.plan_id()
            payload = {
                "plan_id": pid,
                "request": {},
                "document": document,
                "plan": plan.model_dump(),
                "validation": WeaveValidationResult(ok=True).model_dump(),
                "candidate_notes": [],
            }
            obsidian_writer.save_plan(pid, payload)

            # Apply with fiqh → create_seed_note
            req = ApplyWeaveRequest(
                plan_id=pid,
                apply_mode="create_note",
                missing_link_actions={"Fiqh": "create_seed_note"},
            )
            resp = service.apply_weave_plan(req)

            check("apply returns ok", resp.status == "ok")
            check("main note created", len(resp.created_files) == 1)
            check("Fiqh seed created", len(resp.created_seed_notes) >= 1)

            # Source pack structure
            source_pack = vault_dir / "01 Sources" / folder_title
            check("source pack folder exists", source_pack.exists())
            source_hub = source_pack / f"{folder_title}.md"
            check("source hub exists inside source pack", source_hub.exists())

            # Source hub has clean title (no .pdf)
            hub_content = source_hub.read_text(encoding="utf-8")
            check("source hub heading has no .pdf", ".pdf" not in hub_content.split("# ")[1].split("\n")[0])

            # Main note in Notes/ subfolder
            notes_dir = source_pack / "Notes"
            check("Notes/ created when note written", notes_dir.exists())
            note_files = list(notes_dir.glob("*.md"))
            check("note file written in Notes/", len(note_files) == 1)

            # Fiqh seed note
            fiqh_path = vault_dir / "02 Knowledge" / "Terms" / "Fiqh.md"
            check("Fiqh.md in 02 Knowledge/Terms/", fiqh_path.exists())
            fiqh_content = fiqh_path.read_text(encoding="utf-8")
            check("Fiqh seed no .pdf in Seen in Sources", ".pdf" not in fiqh_content)
            check("Fiqh seed uses clean title in Seen in Sources", f"[[{clean}]]" in fiqh_content)
            check("Fiqh seed has no empty Related section", "## Related" not in fiqh_content)

            # Source hub Knowledge Links updated
            hub_content2 = source_hub.read_text(encoding="utf-8")
            check("source hub Knowledge Links has [[Fiqh]]", "[[Fiqh]]" in hub_content2)

            # Idempotency: second apply
            resp2 = service.apply_weave_plan(req)
            check("second apply is already_applied", resp2.already_applied)

            # After creation, Fiqh resolves as use_existing
            from engine.knowledge_weaving.vault_index import build_vault_index, check_link_exists
            with mock.patch("engine.knowledge_weaving.vault_index.vault_root", return_value=vault_dir):
                entries = build_vault_index()
                found, entry = check_link_exists("Fiqh", entries)
            check("Fiqh resolves as use_existing after creation", found)

    print("\nVALIDATION PASSED — all Fiqh source pack checks passed.")


if __name__ == "__main__":
    print("Running Fiqh source pack end-to-end test...")
    run_tests()
