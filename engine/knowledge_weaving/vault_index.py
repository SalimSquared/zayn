"""Small Obsidian vault index for Knowledge Weaving candidate links."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from engine.knowledge_weaving.models import CandidateVaultNote
from engine.settings.local_settings import get_settings
from engine.storage.obsidian_workspace import safe_filename


def vault_root() -> Path | None:
    exports = get_settings().get("exports", {})
    vault = exports.get("obsidian_vault_path")
    if not vault:
        return None
    return Path(vault).expanduser()


def vault_enabled() -> bool:
    exports = get_settings().get("exports", {})
    return bool(exports.get("write_to_obsidian") and vault_root())


def relative_to_vault(path: Path, root: Path) -> str:
    return str(path.resolve().relative_to(root.resolve()))


def extract_frontmatter(markdown: str) -> dict[str, Any]:
    if not markdown.startswith("---"):
        return {}
    parts = markdown.split("---", 2)
    if len(parts) < 3:
        return {}
    data: dict[str, Any] = {}
    for line in parts[1].splitlines():
        if ":" not in line:
            continue
        key, value = line.split(":", 1)
        value = value.strip().strip('"')
        if key.strip() in {"type", "aliases", "tags"}:
            data[key.strip()] = value
    return data


def title_from_path(path: Path, markdown: str) -> str:
    for line in markdown.splitlines()[:20]:
        if line.startswith("# "):
            return line[2:].strip()
    return path.stem


def terms_from_text(text: str, limit: int = 40) -> list[str]:
    words = re.findall(r"[\wĀāĪīŪūḌḍḤḥṢṣṬṭẒẓʿʾ'’\-]{4,}", text, flags=re.UNICODE)
    stop = {
        "this", "that", "with", "from", "have", "what", "when", "where",
        "which", "about", "there", "their", "because", "document", "zayn",
    }
    seen: set[str] = set()
    terms: list[str] = []
    for word in words:
        key = word.lower().strip("-'’")
        if key in stop or key in seen:
            continue
        seen.add(key)
        terms.append(key)
        if len(terms) >= limit:
            break
    return terms


def score_note(path: Path, title: str, markdown: str, terms: list[str]) -> tuple[float, str]:
    hay_title = title.lower()
    hay_path = str(path).lower()
    head = markdown[:3000].lower()
    score = 0.0
    reasons: list[str] = []
    for term in terms:
        if term in hay_title:
            score += 8
            reasons.append(f"title match: {term}")
        if term in hay_path:
            score += 3
        count = head.count(term)
        if count:
            score += min(count, 5)
    return score, "; ".join(reasons[:3]) or "content overlap"


def search_candidate_notes(query_text: str, *, limit: int = 20) -> list[CandidateVaultNote]:
    root = vault_root()
    if root is None or not root.exists():
        return []
    terms = terms_from_text(query_text)
    if not terms:
        return []
    candidates: list[CandidateVaultNote] = []
    for path in root.rglob("*.md"):
        if ".obsidian" in path.parts:
            continue
        try:
            markdown = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        title = title_from_path(path, markdown)
        score, reason = score_note(path, title, markdown, terms)
        if score <= 0:
            continue
        fm = extract_frontmatter(markdown)
        excerpt = re.sub(r"\s+", " ", markdown[:700]).strip()
        candidates.append(CandidateVaultNote(
            title=title,
            path=relative_to_vault(path, root),
            note_type=str(fm.get("type") or "") or None,
            aliases=[],
            tags=[],
            excerpt=excerpt,
            reason=reason,
            score=score,
            exists=True,
        ))
    candidates.sort(key=lambda item: item.score, reverse=True)
    return candidates[:limit]


def document_folder_title(document: dict[str, Any]) -> str:
    return safe_filename(
        document.get("original_filename") or document.get("title") or document.get("document_id") or "Document",
        "Document",
    )

