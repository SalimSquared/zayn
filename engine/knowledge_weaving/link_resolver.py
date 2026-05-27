"""Missing link resolver for Zayn Knowledge Weaving."""

from __future__ import annotations

import re
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from engine.knowledge_weaving.vault_index import VaultIndexEntry

from engine.knowledge_weaving.models import LinkResolutionResult

WIKILINK_RE = re.compile(r"\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]")

VAGUE_PATTERNS = re.compile(
    r"^(this|that|the|a|an|it|they|these|those|here|there|"
    r"introduction|overview|summary|conclusion|notes?|details?)\b",
    re.I,
)

TERM_INDICATORS = frozenset({
    "fiqh", "fatwa", "bay'a", "mihna", "tawhid", "madhhab", "shariah", "sharia",
    "caliph", "caliphate", "imam", "imamate", "ulama", "hadith", "sunnah", "quran",
    "ijma", "qiyas", "ijtihad", "kalam", "aqida", "bid'a", "kafir", "shirk",
    "zakat", "hajj", "waqf", "dhimmi", "jizya", "khilafa", "sultan", "vizier",
    "umayyad", "abbasid", "fatimid", "ottoman", "mamluk",
})


def parse_wikilinks(markdown: str) -> list[str]:
    return [m.group(1).strip() for m in WIKILINK_RE.finditer(markdown)]


def _is_vague(title: str) -> bool:
    return bool(VAGUE_PATTERNS.match(title.strip())) or len(title.strip()) < 3


def _likely_type(title: str) -> str:
    lower = title.lower().strip()
    if lower in TERM_INDICATORS or lower.replace("'", "").replace("ʿ", "") in TERM_INDICATORS:
        return "term"
    words = title.split()
    if len(words) == 1:
        return "term"
    if len(words) <= 4:
        return "concept"
    if "?" in title:
        return "question"
    if len(words) > 5:
        return "claim"
    return "concept"


def _likely_scope(title: str, note_type: str) -> str:
    if note_type in ("term", "concept", "person", "framework"):
        return "global"
    return "document"


def _suggest_path(title: str, note_type: str) -> str:
    from engine.knowledge_weaving.note_templates import SEED_NOTE_FOLDERS
    safe = re.sub(r'[<>:"/\\|?*\x00-\x1f]', " ", title).strip()[:90]
    folder = SEED_NOTE_FOLDERS.get(note_type, "02 Knowledge/Concepts")
    return f"{folder}/{safe}.md"


def resolve_link(
    raw: str,
    *,
    index_entries: "list[VaultIndexEntry] | None" = None,
    registry: dict[str, Any] | None = None,
) -> LinkResolutionResult:
    from engine.knowledge_weaving.vault_index import check_link_exists, find_note_by_alias
    from engine.knowledge_weaving.knowledge_registry import get_canonical

    title = raw.strip()
    if _is_vague(title):
        return LinkResolutionResult(
            raw_link=raw,
            canonical_title=title,
            exists=False,
            likely_type="unknown",
            scope="unknown",
            importance="low",
            recommended_action="reject",
            reason="Too vague or too short to be a useful note.",
        )

    # Check registry
    reg_entry = get_canonical(title)
    if reg_entry:
        return LinkResolutionResult(
            raw_link=raw,
            canonical_title=reg_entry["canonical_title"],
            exists=True,
            existing_path=reg_entry["path"],
            likely_type=reg_entry.get("type", "concept"),
            scope="global",
            importance="high",
            recommended_action="use_existing",
            reason="Found in Knowledge Registry.",
        )

    # Check vault index
    found, entry = check_link_exists(title, index_entries)
    if found and entry:
        via_alias = not entry.matches_title(title)
        return LinkResolutionResult(
            raw_link=raw,
            canonical_title=entry.title,
            exists=True,
            exists_via_alias=via_alias,
            existing_path=entry.path,
            likely_type=entry.note_type or "unknown",
            scope="global" if (entry.note_type in {"term", "concept", "person"}) else "document",
            importance="high" if entry.note_type in {"term", "concept"} else "medium",
            recommended_action="use_existing",
            reason="Found existing note in vault" + (" via alias" if via_alias else "") + ".",
        )

    # Not found — classify the missing link
    note_type = _likely_type(title)
    scope = _likely_scope(title, note_type)
    importance = "high" if (note_type in ("term",) or title.lower() in TERM_INDICATORS) else "medium"
    if note_type in ("term", "concept") and scope == "global" and importance == "high":
        action = "create_seed_note"
    elif note_type in ("term", "concept") and scope == "global":
        action = "queue"
    elif note_type in ("claim", "question"):
        action = "queue"
    else:
        action = "leave_unresolved"

    return LinkResolutionResult(
        raw_link=raw,
        canonical_title=title,
        exists=False,
        likely_type=note_type,
        scope=scope,
        importance=importance,
        recommended_action=action,
        suggested_path=_suggest_path(title, note_type),
        reason=f"Missing {note_type} — {scope} scope.",
    )


def resolve_all_links(
    markdown: str,
    *,
    index_entries: "list[VaultIndexEntry] | None" = None,
) -> list[LinkResolutionResult]:
    links = parse_wikilinks(markdown)
    seen: set[str] = set()
    results: list[LinkResolutionResult] = []
    for raw in links:
        if raw.lower() in seen:
            continue
        seen.add(raw.lower())
        results.append(resolve_link(raw, index_entries=index_entries))
    return results
