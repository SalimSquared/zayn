"""Validation and path safety for Knowledge Weaving plans."""

from __future__ import annotations

from pathlib import Path

from engine.knowledge_weaving.models import WeaveNotePlan, WeaveValidationResult
from engine.knowledge_weaving.vault_index import vault_root


def is_safe_relative_path(path: str) -> bool:
    p = Path(path)
    return not p.is_absolute() and ".." not in p.parts and bool(path.strip())


def validate_plan(plan: WeaveNotePlan, existing_candidate_paths: set[str] | None = None) -> WeaveValidationResult:
    errors: list[str] = []
    warnings: list[str] = list(plan.warnings or [])
    root = vault_root()
    if root is None:
        errors.append("Obsidian vault path is not configured.")
    if not is_safe_relative_path(plan.destination.path):
        errors.append("Destination path is not safe.")
    if not plan.markdown.strip():
        errors.append("Plan markdown is empty.")
    if plan.destination.path.lower().endswith(".md") is False:
        errors.append("Destination path must be a Markdown file.")

    known = existing_candidate_paths or set()
    for link in plan.existing_links_used:
        if link.path and link.path not in known:
            warnings.append(f"Existing link not in candidate set: {link.title}")

    return WeaveValidationResult(ok=not errors, warnings=warnings, errors=errors)


def absolute_destination(relative_path: str) -> Path:
    root = vault_root()
    if root is None:
        raise ValueError("Obsidian vault path is not configured.")
    if not is_safe_relative_path(relative_path):
        raise ValueError("Destination path is not safe.")
    out = (root / relative_path).resolve()
    if root.resolve() not in out.parents and out != root.resolve():
        raise ValueError("Destination path escapes the Obsidian vault.")
    return out

