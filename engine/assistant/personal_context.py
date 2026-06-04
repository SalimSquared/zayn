"""Private global personal-context loader for Zayn.

``working_with_salim.md`` is broader than the document learning profiles. It is
used silently to shape Zayn's general helpfulness and prioritization.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from engine.paths import DATA_DIR, REPO_ROOT
from engine.settings.local_settings import get_settings, load_settings_file, save_settings_file

FILENAME = "working_with_salim.md"
CONTEXT_DIR = DATA_DIR / "personal_context"


def personal_context_enabled() -> bool:
    return bool(get_settings().get("personal_context", {}).get("enabled", True))


def _candidate_paths() -> list[Path]:
    settings = get_settings()
    personal = settings.get("personal_context", {})
    candidates: list[Path] = []
    explicit = personal.get("working_with_salim_path", "")
    if explicit:
        candidates.append(Path(explicit).expanduser())

    candidates.extend([
        CONTEXT_DIR / FILENAME,
    ])

    vault = settings.get("exports", {}).get("obsidian_vault_path", "")
    if vault:
        # Legacy fallback only. Keep this personal profile outside Obsidian by
        # default so it does not appear as a random vault note.
        vault_path = Path(vault).expanduser()
        candidates.extend([
            vault_path / "Zayn System" / FILENAME,
            vault_path / "Zayn System" / "Personal Context" / FILENAME,
            vault_path / FILENAME,
        ])

    candidates.extend([
        REPO_ROOT / FILENAME,
        REPO_ROOT / "docs" / FILENAME,
        REPO_ROOT / "data" / FILENAME,
    ])
    return candidates


def resolve_context_path() -> Path | None:
    candidates = _candidate_paths()
    for path in candidates:
        if path.is_file():
            return path
    return candidates[0] if candidates else None


def load_personal_context() -> tuple[str, Path | None]:
    if not personal_context_enabled():
        return "", resolve_context_path()
    path = resolve_context_path()
    if not path or not path.is_file():
        return "", path
    try:
        return path.read_text(encoding="utf-8"), path
    except (OSError, UnicodeDecodeError):
        return "", path


def personal_context_status() -> dict[str, Any]:
    content, path = load_personal_context()
    exists = bool(path and path.is_file())
    stat = path.stat() if exists and path else None
    enabled = personal_context_enabled()
    return {
        "id": "working_with_salim",
        "label": "Working With Salim",
        "enabled": enabled,
        "path": str(path) if path else "",
        "exists": exists,
        "loaded": bool(content),
        "char_count": len(content),
        "last_modified": stat.st_mtime if stat else None,
        "warning": "" if content or not enabled else f"{FILENAME} was not found or could not be read.",
    }


def update_personal_context_settings(payload: dict[str, Any]) -> dict[str, Any]:
    current = load_settings_file()
    current.setdefault("personal_context", {})
    incoming = payload.get("personal_context", payload)
    if "enabled" in incoming:
        current["personal_context"]["enabled"] = bool(incoming.get("enabled"))
    if "working_with_salim_path" in incoming:
        current["personal_context"]["working_with_salim_path"] = str(
            incoming.get("working_with_salim_path") or ""
        )
    save_settings_file(current)
    return personal_context_status()
