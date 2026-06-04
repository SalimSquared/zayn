"""Validation for project instruction generation fallback behavior."""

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

    import asyncio
    from engine.projects import instruction_generator, store
    from engine.projects.models import ProjectSourceSummary

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    project = store.create_project("Islamic Education Project")
    project = store.add_source(
        project,
        ProjectSourceSummary(
            document_id="doc_instruction",
            title="Islamic Education Frameworks",
            original_filename="Islamic Education Frameworks.pdf",
            file_type="pdf",
            source_type="pdf",
            page_count=44,
            key_terms=["Education", "Frameworks"],
        ),
    )
    text, generated, provider, warning = asyncio.run(
        instruction_generator.generate_instructions(
            project,
            "Use this project to compare Islamic education frameworks.",
        )
    )
    check("fallback returns instructions", "Islamic Education Project" in text)
    check("generated mode includes required sections", all(section in text for section in [
        "## Project Purpose",
        "## Intended Output",
        "## How Zayn Should Help",
        "## How Zayn Should Use Sources",
        "## How Zayn Should Answer Questions",
        "## How Zayn Should Create Obsidian Notes",
        "## Important Distinctions to Preserve",
        "## Things to Avoid",
        "## Preferred Outputs",
        "## Memory Update Rules",
        "## Source-Grounding Rules",
    ]))
    check("file intake summaries influence instructions", "Islamic Education Frameworks" in text and "44 pages" in text)
    check("fallback not marked as llm generated", generated is False)
    check("fallback provider is local template", provider == "local_template")
    check("warning explains fallback", bool(warning))
    check("no private profile content", "working_with_salim" not in text.lower())

    from engine.projects.obsidian_project_writer import instructions_markdown

    exact = "Use my exact terms.\nDo not rewrite this."
    exact_project = store.update_project(project, instructions=exact, instructions_mode="exact")
    exact_markdown = instructions_markdown(exact_project)
    check("exact mode preserves exact text", exact in exact_markdown)

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
