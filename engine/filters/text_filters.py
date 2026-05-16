"""Text-level cleanup filters for KalamReader.

These operate on a segment's text to produce ``clean_tts_text`` — what Zayn
actually speaks. They never touch ``original_text``. Regexes are deliberately
conservative so normal prose (and Arabic script) is left intact.
"""

from __future__ import annotations

import re

# http(s):// or www. URLs.
_URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)

# Bracketed spans (non-nested — conservative on purpose).
_ROUND_RE = re.compile(r"\([^()]*\)")
_SQUARE_RE = re.compile(r"\[[^\[\]]*\]")
_CURLY_RE = re.compile(r"\{[^{}]*\}")

# Simple numeric citations: [12], [1, 2], [3; 4].
_CITATION_BRACKET_RE = re.compile(r"\[\s*\d+(?:\s*[,;]\s*\d+)*\s*\]")
# Simple author-year citations: (Smith, 2020), (Smith et al., 2020),
# (Smith and Jones, 2019). A 4-digit year is required to stay conservative.
_AUTHOR = r"[A-Z][A-Za-z.'\-]+"
_CITATION_PAREN_RE = re.compile(
    r"\(\s*" + _AUTHOR
    + r"(?:\s+(?:and|&)\s+" + _AUTHOR + r")?"
    + r"(?:\s+et al\.?)?"
    + r",?\s*\d{4}[a-z]?\s*\)"
)


def clean_text(text: str, text_filters: dict) -> str:
    """Return cleaned TTS text for ``text`` given the ``text_filters`` settings.

    Order: URLs, citations, then bracket spans, then whitespace. Each enabled
    filter only removes what it targets; everything else is preserved.
    """
    result = text or ""

    if text_filters.get("remove_urls"):
        result = _URL_RE.sub(" ", result)

    if text_filters.get("remove_citations"):
        result = _CITATION_BRACKET_RE.sub(" ", result)
        result = _CITATION_PAREN_RE.sub(" ", result)

    if text_filters.get("remove_round_brackets"):
        result = _ROUND_RE.sub(" ", result)
    if text_filters.get("remove_square_brackets"):
        result = _SQUARE_RE.sub(" ", result)
    if text_filters.get("remove_curly_brackets"):
        result = _CURLY_RE.sub(" ", result)

    if text_filters.get("remove_repeated_whitespace", True):
        result = " ".join(result.split())
    else:
        result = result.strip()
    return result
