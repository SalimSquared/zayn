"""Deterministic cleanup for durable Obsidian notes."""

from __future__ import annotations

import re


RESIDUE_PATTERNS = [
    r"^\s*sure[,.!]*\s*$",
    r"^\s*great question[,.!]*\s*$",
    r"^\s*here(?:'s| is)\s+.*?:\s*$",
    r"^\s*hope this helps[.!]*\s*$",
    r"^\s*let me know if .*?\s*$",
    r"^\s*anything else you want .*?\?\s*$",
    r"^\s*do you want me to .*?\?\s*$",
]


def clean_chat_residue(markdown: str) -> str:
    """Remove common assistant-chat residue without stripping real content."""
    lines: list[str] = []
    for raw in markdown.splitlines():
        line = raw.rstrip()
        stripped = line.strip()
        if not stripped:
            lines.append("")
            continue
        if any(re.match(pattern, stripped, flags=re.IGNORECASE) for pattern in RESIDUE_PATTERNS):
            continue
        lines.append(line)
    cleaned = "\n".join(lines)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
    return cleaned + "\n" if cleaned else ""


def markdown_excerpt(markdown: str, limit: int = 5000) -> str:
    cleaned = clean_chat_residue(markdown)
    return cleaned[:limit].rstrip()

