"""Validation that project context engine uses context packs when present."""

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

    from engine.projects import context_pack, service
    from engine.projects.context_engine import build_project_context_bundle, bundle_to_prompt_context
    from engine.settings.local_settings import DEFAULT_SETTINGS, save_settings_file

    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["exports"]["write_to_obsidian"] = False
    save_settings_file(settings)

    project = service.create_project("Pack Context Project")
    context_pack.build_context_pack(project.project_id)
    bundle = build_project_context_bundle(project_id=project.project_id, user_message="What is this project about?")
    prompt = bundle_to_prompt_context(bundle)

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    check("context pack loaded", bundle.trace.get("context_pack_used") is True)
    check("prompt labels context pack", "PROJECT CONTEXT PACK" in prompt)
    check("trace source includes context pack", "context_pack" in bundle.trace.get("context_sources", []))

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
