"""Local Markdown learning-profile loader for Zayn."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from engine.paths import DATA_DIR, REPO_ROOT
from engine.settings.local_settings import get_settings, load_settings_file, save_settings_file

PROFILE_DIR = DATA_DIR / "learning_profiles"
DOCUMENT_PROFILE_PATH = PROFILE_DIR / "document_profiles.json"


@dataclass(frozen=True)
class ProfileSpec:
    id: str
    label: str
    filename: str
    settings_key: str


PROFILES: dict[str, ProfileSpec] = {
    "deep_learning": ProfileSpec(
        id="deep_learning",
        label="Deep Learning",
        filename="deeplearning.md",
        settings_key="deep_learning_path",
    ),
    "academic_study": ProfileSpec(
        id="academic_study",
        label="Academic Study",
        filename="academicstudy.md",
        settings_key="academic_study_path",
    ),
}


def sanitize_profile_id(profile_id: str | None) -> str:
    if profile_id in PROFILES:
        return profile_id
    return default_profile_id()


def default_profile_id() -> str:
    configured = get_settings().get("learning_profiles", {}).get(
        "default_learning_profile",
        "deep_learning",
    )
    return configured if configured in PROFILES else "deep_learning"


def _candidate_paths(spec: ProfileSpec) -> list[Path]:
    settings = get_settings()
    profile_settings = settings.get("learning_profiles", {})
    explicit = profile_settings.get(spec.settings_key, "")
    candidates: list[Path] = []
    if explicit:
        candidates.append(Path(explicit).expanduser())

    candidates.append(PROFILE_DIR / spec.filename)
    vault = settings.get("exports", {}).get("obsidian_vault_path", "")
    if vault:
        # Legacy fallback only. New installs keep private profile files outside
        # Obsidian so the vault stays a learning space, not an app config store.
        vault_path = Path(vault).expanduser()
        candidates.append(vault_path / "Zayn System" / "Learning Profiles" / spec.filename)
        candidates.append(vault_path / spec.filename)
    candidates.append(REPO_ROOT / spec.filename)
    candidates.append(REPO_ROOT / "docs" / spec.filename)
    candidates.append(REPO_ROOT / "data" / spec.filename)
    return candidates


def resolve_profile_path(profile_id: str) -> Path | None:
    spec = PROFILES.get(profile_id)
    if not spec:
        return None
    for path in _candidate_paths(spec):
        if path.is_file():
            return path
    return _candidate_paths(spec)[0]


def load_profile(profile_id: str | None) -> tuple[str, str, Path | None]:
    profile_id = sanitize_profile_id(profile_id)
    path = resolve_profile_path(profile_id)
    if not path or not path.is_file():
        return profile_id, "", path
    try:
        return profile_id, path.read_text(encoding="utf-8"), path
    except (OSError, UnicodeDecodeError):
        return profile_id, "", path


def profile_status(profile_id: str) -> dict[str, Any]:
    spec = PROFILES[profile_id]
    resolved_id, content, path = load_profile(profile_id)
    exists = bool(path and path.is_file())
    stat = path.stat() if exists and path else None
    return {
        "id": resolved_id,
        "label": spec.label,
        "path": str(path) if path else "",
        "exists": exists,
        "loaded": bool(content),
        "char_count": len(content),
        "last_modified": stat.st_mtime if stat else None,
        "warning": "" if content else f"{spec.filename} was not found or could not be read.",
    }


def profiles_status() -> dict[str, Any]:
    return {
        "profiles": {profile_id: profile_status(profile_id) for profile_id in PROFILES},
        "default_profile": default_profile_id(),
    }


def update_profile_settings(payload: dict[str, Any]) -> dict[str, Any]:
    current = load_settings_file()
    current.setdefault("learning_profiles", {})
    incoming = payload.get("learning_profiles", payload)
    for key in ("deep_learning_path", "academic_study_path"):
        if key in incoming:
            current["learning_profiles"][key] = str(incoming.get(key) or "")
    default = incoming.get("default_learning_profile")
    if default in PROFILES:
        current["learning_profiles"]["default_learning_profile"] = default
    save_settings_file(current)
    return profiles_status()


def _read_document_profiles() -> dict[str, str]:
    if not DOCUMENT_PROFILE_PATH.exists():
        return {}
    try:
        data = json.loads(DOCUMENT_PROFILE_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (json.JSONDecodeError, UnicodeDecodeError):
        return {}


def _write_document_profiles(data: dict[str, str]) -> None:
    DOCUMENT_PROFILE_PATH.parent.mkdir(parents=True, exist_ok=True)
    DOCUMENT_PROFILE_PATH.write_text(json.dumps(data, indent=2), encoding="utf-8")


def get_document_profile_id(document_id: str | None) -> str:
    if not document_id:
        return default_profile_id()
    profile_id = _read_document_profiles().get(document_id)
    return profile_id if profile_id in PROFILES else default_profile_id()


def set_document_profile_id(document_id: str, profile_id: str) -> str:
    clean = sanitize_profile_id(profile_id)
    data = _read_document_profiles()
    data[document_id] = clean
    _write_document_profiles(data)
    return clean


def document_profile_status(document_id: str | None) -> dict[str, Any]:
    profile_id = get_document_profile_id(document_id)
    return {
        "document_id": document_id,
        "selected_profile": profile_id,
        "profile": profile_status(profile_id),
        "default_profile": default_profile_id(),
    }
