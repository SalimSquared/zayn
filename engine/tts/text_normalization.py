"""Strip Markdown formatting from assistant message text before TTS.

Chat responses from the LLM contain Markdown syntax. This module converts
them to clean speech text so Azure TTS (or Chatterbox) does not speak
asterisks, hash symbols, or URL syntax aloud.
"""

from __future__ import annotations

import re


def strip_markdown_for_tts(text: str) -> str:
    """Remove Markdown syntax from *text* to produce clean spoken text.

    The resulting string is suitable for feeding directly to a TTS engine.
    Formatting is removed; inline content is preserved.
    """
    if not text:
        return text

    # Fenced code blocks — keep the code text, drop the fences.
    text = re.sub(r"```[^\n]*\n([\s\S]*?)```", lambda m: m.group(1).strip(), text)
    # Single-line code spans — drop the backticks, keep the content.
    text = re.sub(r"`([^`\n]+)`", r"\1", text)

    # ATX headers: "# Heading" → "Heading"
    text = re.sub(r"^#{1,6}\s+", "", text, flags=re.MULTILINE)

    # Bold + italic: ***text*** / **text** / *text* / ___text___ / __text__ / _text_
    text = re.sub(r"\*{3}([^*\n]+)\*{3}", r"\1", text)
    text = re.sub(r"\*{2}([^*\n]+)\*{2}", r"\1", text)
    text = re.sub(r"\*([^*\n]+)\*", r"\1", text)
    text = re.sub(r"_{3}([^_\n]+)_{3}", r"\1", text)
    text = re.sub(r"_{2}([^_\n]+)_{2}", r"\1", text)
    text = re.sub(r"_([^_\n]+)_", r"\1", text)

    # Images must come before inline links so the leading ! is consumed first.
    text = re.sub(r"!\[([^\]]*)\]\([^)]*\)", lambda m: m.group(1) or "", text)
    # Inline links: [text](url) → text
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    # Reference links: [text][ref] → text
    text = re.sub(r"\[([^\]]+)\]\[[^\]]*\]", r"\1", text)

    # Blockquotes: strip leading "> "
    text = re.sub(r"^>\s?", "", text, flags=re.MULTILINE)

    # Horizontal rules
    text = re.sub(r"^[-*_]{3,}\s*$", "", text, flags=re.MULTILINE)

    # Unordered list markers: "- item" / "* item" / "+ item"
    text = re.sub(r"^[ \t]*[-*+]\s+", "", text, flags=re.MULTILINE)
    # Ordered list markers: "1. item"
    text = re.sub(r"^[ \t]*\d+\.\s+", "", text, flags=re.MULTILINE)

    # Collapse multiple blank lines to one.
    text = re.sub(r"\n{3,}", "\n\n", text)
    # Collapse multiple spaces.
    text = re.sub(r" {2,}", " ", text)

    return text.strip()
