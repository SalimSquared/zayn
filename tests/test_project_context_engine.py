"""Validation for project context assembly."""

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

    from engine.db.schema import init_db
    from engine.db.repository import upsert_document
    from engine.projects import service, store
    from engine.projects.context_engine import build_project_context_bundle, bundle_to_prompt_context
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file

    vault = Path(tmp_ctx.name) / "Vault"
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = True
    settings["exports"]["obsidian_vault_path"] = str(vault)
    save_settings_file(settings)
    init_db()

    extracted = Path(tmp_ctx.name) / "source.json"
    extracted.write_text(json.dumps({
        "segments": [
            {"id": "seg_1", "page_number": 3, "original_text": "The Mihna connected theological doctrine to caliphal legal authority.", "is_skipped": False},
            {"id": "seg_2", "page_number": 4, "original_text": "A fatwa could carry political consequences when allegiance was contested.", "is_skipped": False},
        ]
    }), encoding="utf-8")
    upsert_document({
        "document_id": "doc_mihna",
        "original_filename": "Mihna Source.pdf",
        "stored_pdf_path": str(Path(tmp_ctx.name) / "mihna.pdf"),
        "extracted_json_path": str(extracted),
        "parser": "pymupdf",
        "page_count": 5,
        "block_count": 2,
        "segment_count": 2,
    })
    project = service.create_project("Mihna Project")
    project = service.link_document(project.project_id, "doc_mihna")
    project = service.save_instructions(
        project.project_id,
        instructions="# Instructions\n\nUse source-grounded answers.",
        purpose_raw="Understand legal authority and the Mihna.",
        mode="generated",
    )
    wm = vault / project.working_memory_path
    wm.write_text("# Working Memory\n\nThe project is tracking caliphal legitimacy.", encoding="utf-8")
    (vault / "02 Knowledge" / "Terms").mkdir(parents=True)
    (vault / "02 Knowledge" / "Terms" / "Mihna.md").write_text("# Mihna\n\nA dispute over theological authority and political power.", encoding="utf-8")

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    bundle = build_project_context_bundle(
        project_id=project.project_id,
        user_message="How does this connect to the Mihna and legal authority?",
        active_document_id="doc_mihna",
    )
    prompt_context = bundle_to_prompt_context(bundle)
    check("loads project instructions", "Use source-grounded answers" in bundle.instructions)
    check("loads Working Memory.md", "caliphal legitimacy" in bundle.working_memory)
    check("loads Sources.md", "Mihna Source" in bundle.sources_markdown)
    check("includes project sources", len(bundle.source_summaries) == 1)
    check("active document prioritization works", bundle.active_source is not None and bundle.active_source.document_id == "doc_mihna")
    check("includes parsed source segments", any("Mihna connected" in item.excerpt for item in bundle.source_segments))
    check("includes universal knowledge notes", any(item.title == "Mihna" for item in bundle.knowledge_notes))
    check("prompt context labels project sections", "PROJECT INSTRUCTIONS" in prompt_context and "RELEVANT UNIVERSAL KNOWLEDGE" in prompt_context)

    selected = build_project_context_bundle(
        project_id=project.project_id,
        user_message="Explain this in relation to the project.",
        active_document_id="doc_mihna",
        selected_context={"text": "Selected passage about coerced doctrine."},
    )
    check("selected context overrides broad retrieval", selected.trace["selected_context_used"] is True and len(selected.source_segments) <= 4)

    missing = build_project_context_bundle(project_id=project.project_id, user_message="What is this project about?")
    check("handles missing active source gracefully", missing.active_source is None)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
