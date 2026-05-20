"""Simple local keyword search over the configured Obsidian vault."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from engine.settings.local_settings import get_settings

MAX_FILE_BYTES = 500_000


def configured_vault_path() -> Path | None:
    vault = (get_settings().get("exports") or {}).get("obsidian_vault_path")
    if not vault:
        return None
    return Path(vault).expanduser().resolve()


def _safe_snippet(text: str, query_terms: list[str], size: int = 220) -> str:
    lowered = text.lower()
    idx = -1
    for term in query_terms:
        idx = lowered.find(term)
        if idx >= 0:
            break
    if idx < 0:
        idx = 0
    start = max(0, idx - size // 3)
    snippet = re.sub(r"\s+", " ", text[start:start + size]).strip()
    return snippet


def _title_for(path: Path, text: str) -> str:
    for line in text.splitlines()[:40]:
        stripped = line.strip()
        if stripped.startswith("#"):
            return stripped.lstrip("#").strip() or path.stem
    return path.stem


def search_vault(query: str, limit: int = 10) -> dict[str, Any]:
    vault = configured_vault_path()
    if vault is None:
        return {
            "status": "error",
            "query": query,
            "results": [],
            "message": "No Obsidian vault path is configured.",
        }
    if not vault.exists() or not vault.is_dir():
        return {
            "status": "error",
            "query": query,
            "results": [],
            "message": f"Obsidian vault not found: {vault}",
        }

    terms = [term.lower() for term in re.findall(r"[\w\u0600-\u06FF]+", query) if len(term) >= 2]
    if not terms:
        return {"status": "ok", "query": query, "results": [], "vault_path": str(vault)}

    results: list[dict[str, Any]] = []
    for path in vault.rglob("*.md"):
        if ".obsidian" in path.parts:
            continue
        try:
            if path.stat().st_size > MAX_FILE_BYTES:
                continue
            text = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        lowered_text = text.lower()
        path_text = str(path.relative_to(vault)).lower()
        score = 0
        for term in terms:
            if term in path_text:
                score += 8
            if re.search(rf"^#+\s+.*{re.escape(term)}", lowered_text, flags=re.MULTILINE):
                score += 6
            score += min(lowered_text.count(term), 8)
        if score <= 0:
            continue
        try:
            modified = path.stat().st_mtime
        except OSError:
            modified = 0
        results.append({
            "path": str(path),
            "relative_path": str(path.relative_to(vault)),
            "title": _title_for(path, text),
            "snippet": _safe_snippet(text, terms),
            "score": score,
            "modified": modified,
        })

    results.sort(key=lambda item: (item["score"], item["modified"]), reverse=True)
    return {
        "status": "ok",
        "query": query,
        "vault_path": str(vault),
        "results": results[: max(1, min(limit, 25))],
    }
