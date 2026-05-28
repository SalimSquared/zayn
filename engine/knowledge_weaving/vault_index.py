"""Small Obsidian vault index for Knowledge Weaving candidate links."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field as dc_field
from pathlib import Path
from typing import Any

from engine.knowledge_weaving.models import CandidateVaultNote
from engine.paths import DATA_DIR
from engine.settings.local_settings import get_settings
from engine.storage.obsidian_workspace import safe_filename

VAULT_CACHE_PATH = DATA_DIR / "obsidian" / "vault_index.json"


def vault_root() -> Path | None:
    exports = get_settings().get("exports", {})
    vault = exports.get("obsidian_vault_path")
    if not vault:
        return None
    return Path(vault).expanduser()


def vault_enabled() -> bool:
    exports = get_settings().get("exports", {})
    return bool(exports.get("write_to_obsidian") and vault_root())


@dataclass
class VaultIndexEntry:
    title: str
    path: str
    note_type: str | None = None
    aliases: list[str] = dc_field(default_factory=list)
    tags: list[str] = dc_field(default_factory=list)
    outlinks: list[str] = dc_field(default_factory=list)
    excerpt: str = ""
    modified_at: str = ""

    def matches_title(self, query: str) -> bool:
        q = query.lower().strip()
        return self.title.lower() == q

    def matches_alias(self, query: str) -> bool:
        q = query.lower().strip()
        return any(a.lower() == q for a in self.aliases)

    def to_dict(self) -> dict:
        return {
            "title": self.title,
            "path": self.path,
            "note_type": self.note_type,
            "aliases": self.aliases,
            "tags": self.tags,
            "outlinks": self.outlinks,
            "excerpt": self.excerpt,
            "modified_at": self.modified_at,
        }

    @classmethod
    def from_dict(cls, d: dict) -> "VaultIndexEntry":
        fields = {"title", "path", "note_type", "aliases", "tags", "outlinks", "excerpt", "modified_at"}
        return cls(**{k: v for k, v in d.items() if k in fields})


def relative_to_vault(path: Path, root: Path) -> str:
    return str(path.resolve().relative_to(root.resolve()))


def _parse_aliases(fm_text: str) -> list[str]:
    """Extract aliases list from raw frontmatter text."""
    aliases: list[str] = []
    in_aliases = False
    for line in fm_text.splitlines():
        stripped = line.strip()
        if stripped.startswith("aliases:"):
            in_aliases = True
            continue
        if in_aliases:
            if stripped.startswith("- "):
                aliases.append(stripped[2:].strip().strip('"'))
            elif stripped and not stripped.startswith(" ") and not stripped.startswith("-"):
                break
    return aliases


def _parse_tags(fm_text: str) -> list[str]:
    tags: list[str] = []
    in_tags = False
    for line in fm_text.splitlines():
        stripped = line.strip()
        if stripped.startswith("tags:"):
            in_tags = True
            continue
        if in_tags:
            if stripped.startswith("- "):
                tags.append(stripped[2:].strip().strip('"'))
            elif stripped and not stripped.startswith(" ") and not stripped.startswith("-"):
                break
    return tags


def _parse_outlinks(markdown: str) -> list[str]:
    return re.findall(r"\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]", markdown)


def build_vault_entry(path: Path, root: Path) -> "VaultIndexEntry | None":
    try:
        markdown = path.read_text(encoding="utf-8", errors="ignore")
        stat = path.stat()
    except OSError:
        return None
    title = title_from_path(path, markdown)
    rel_path = relative_to_vault(path, root)
    fm = extract_frontmatter(markdown)
    note_type = str(fm.get("type") or "") or None

    # Parse aliases from raw frontmatter text
    fm_text = ""
    if markdown.startswith("---"):
        parts = markdown.split("---", 2)
        if len(parts) >= 3:
            fm_text = parts[1]

    aliases = _parse_aliases(fm_text) or []
    tags = _parse_tags(fm_text) or []
    outlinks = _parse_outlinks(markdown)
    excerpt = re.sub(r"\s+", " ", markdown[:500]).strip()
    import datetime
    modified_at = datetime.datetime.fromtimestamp(stat.st_mtime, tz=datetime.timezone.utc).isoformat(timespec="seconds")
    return VaultIndexEntry(
        title=title,
        path=rel_path,
        note_type=note_type,
        aliases=aliases,
        tags=tags,
        outlinks=outlinks,
        excerpt=excerpt,
        modified_at=modified_at,
    )


def build_vault_index(*, use_cache: bool = False) -> list["VaultIndexEntry"]:
    root = vault_root()
    if root is None or not root.exists():
        return []
    if use_cache and VAULT_CACHE_PATH.exists():
        try:
            data = json.loads(VAULT_CACHE_PATH.read_text(encoding="utf-8"))
            if isinstance(data, list):
                return [VaultIndexEntry.from_dict(d) for d in data]
        except Exception:
            pass
    entries: list[VaultIndexEntry] = []
    for path in root.rglob("*.md"):
        if ".obsidian" in path.parts:
            continue
        entry = build_vault_entry(path, root)
        if entry:
            entries.append(entry)
    return entries


def save_vault_index_cache(entries: list["VaultIndexEntry"]) -> None:
    try:
        VAULT_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
        VAULT_CACHE_PATH.write_text(
            json.dumps([e.to_dict() for e in entries], ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
    except Exception:
        pass


def find_note_by_title(title: str, entries: list["VaultIndexEntry"] | None = None) -> "VaultIndexEntry | None":
    if entries is None:
        entries = build_vault_index()
    for entry in entries:
        if entry.matches_title(title):
            return entry
    return None


def find_note_by_alias(alias: str, entries: list["VaultIndexEntry"] | None = None) -> "VaultIndexEntry | None":
    if entries is None:
        entries = build_vault_index()
    for entry in entries:
        if entry.matches_alias(alias):
            return entry
    return None


def check_link_exists(wikilink: str, entries: list["VaultIndexEntry"] | None = None) -> tuple[bool, "VaultIndexEntry | None"]:
    """Check if a [[wikilink]] target exists. Returns (found, entry)."""
    target = wikilink.strip("[]").split("|")[0].strip()
    if entries is None:
        entries = build_vault_index()
    entry = find_note_by_title(target, entries)
    if entry:
        return True, entry
    entry = find_note_by_alias(target, entries)
    if entry:
        return True, entry
    return False, None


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
    """Return the clean folder/note name for a document (strips .pdf, normalizes)."""
    from engine.storage.obsidian_workspace import clean_source_title
    raw = document.get("original_filename") or document.get("title") or document.get("document_id") or "Document"
    return safe_filename(clean_source_title(raw), "Document")

