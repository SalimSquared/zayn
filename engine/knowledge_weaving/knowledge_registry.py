"""Canonical concept registry for Zayn Knowledge Weaving."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from engine.paths import DATA_DIR

REGISTRY_PATH = DATA_DIR / "obsidian" / "knowledge_registry.json"


def _load_registry() -> dict[str, Any]:
    if not REGISTRY_PATH.exists():
        return {}
    try:
        data = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (json.JSONDecodeError, UnicodeDecodeError):
        return {}


def _save_registry(registry: dict[str, Any]) -> None:
    REGISTRY_PATH.parent.mkdir(parents=True, exist_ok=True)
    REGISTRY_PATH.write_text(json.dumps(registry, ensure_ascii=False, indent=2), encoding="utf-8")


def get_canonical(term: str) -> dict[str, Any] | None:
    """Look up a term by any alias or key; return registry entry or None."""
    registry = _load_registry()
    key = term.lower().strip()
    # Direct key match
    if key in registry:
        return registry[key]
    # Alias match
    for entry in registry.values():
        aliases = entry.get("aliases") or []
        if any(a.lower() == key for a in aliases):
            return entry
    return None


def register_note(*, title: str, path: str, note_type: str, aliases: list[str] | None = None) -> dict[str, Any]:
    """Add or update an entry in the registry. Returns the entry."""
    registry = _load_registry()
    key = title.lower().strip()
    entry = {
        "canonical_title": title,
        "path": path,
        "type": note_type,
        "aliases": aliases or [title.lower()],
    }
    registry[key] = entry
    _save_registry(registry)
    return entry


def update_registry_from_vault(entries: list[Any] | None = None) -> int:
    """Scan vault index entries and register any notes with known types."""
    from engine.knowledge_weaving.vault_index import build_vault_index
    if entries is None:
        entries = build_vault_index()
    registry = _load_registry()
    count = 0
    universal_types = {"term", "concept", "claim", "question", "person", "framework", "bridge"}
    for entry in entries:
        if entry.note_type not in universal_types:
            continue
        key = entry.title.lower().strip()
        if key not in registry:
            registry[key] = {
                "canonical_title": entry.title,
                "path": entry.path,
                "type": entry.note_type,
                "aliases": entry.aliases or [entry.title.lower()],
            }
            count += 1
    if count:
        _save_registry(registry)
    return count


def list_registry() -> dict[str, Any]:
    return _load_registry()
