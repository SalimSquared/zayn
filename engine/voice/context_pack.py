"""Bounded prompt context for speech-to-text providers."""

from __future__ import annotations

from typing import Any


LEXICON = [
    "Zayn",
    "Obsidian",
    "DeepSeek",
    "Maliki",
    "fiqh",
    "hadith",
    "Qur'an",
    "Hausa",
    "Kano",
    "Nana Asma'u",
    "Sokoto",
    "Islam",
    "Arabic",
]

COMMAND_HINTS = [
    "explain this passage",
    "read this aloud",
    "summarize this project",
    "add task",
    "save this to Obsidian",
    "create synthesis preview",
]


def _clean(value: Any, limit: int = 120) -> str:
    if not isinstance(value, str):
        return ""
    return " ".join(value.split()).strip()[:limit]


def build_voice_context_prompt(context: dict[str, Any] | None, settings: dict[str, Any]) -> str | None:
    """Build a short STT prompt without sending full documents or private files."""
    if not settings.get("openai_transcription_prompt_enabled", True):
        return None
    context = context if isinstance(context, dict) else {}
    surface = _clean(context.get("activeSurface") or context.get("surface"), 40)
    document_title = _clean(context.get("activeDocumentTitle"), 140)
    project_title = _clean(context.get("activeProjectTitle"), 140)
    active_question = _clean(context.get("activeQuestion"), 180)
    source_title = _clean(context.get("activeSourceTitle"), 140)
    selected = _clean(context.get("selectedPassageText") or context.get("activeSegmentText"), 500)

    last_result = context.get("lastVoiceResult") or {}
    last_title = _clean(last_result.get("lastResultTitle"), 120)
    last_summary = _clean(last_result.get("lastResultSummary"), 240)

    # CM-4 memory additions
    conv_mem = context.get("conversationMemory") or {}
    current_topic = _clean(conv_mem.get("currentTopic"), 100)
    unresolved_target = _clean(conv_mem.get("unresolvedFollowUpTarget"), 100)
    last_read = _clean(conv_mem.get("lastReadPassage") or context.get("lastReadPassage"), 240)

    lines = [
        "Transcribe a spoken Zayn command accurately.",
        "Zayn is a local-first reading, notes, projects, tasks, and Obsidian assistant.",
    ]
    if surface:
        lines.append(f"Current surface: {surface}.")
    if document_title:
        lines.append(f"Active document: {document_title}.")
    if project_title:
        lines.append(f"Active project: {project_title}.")
    if current_topic:
        lines.append(f"Current topic: {current_topic}.")
    if unresolved_target:
        lines.append(f"Referring to: {unresolved_target}.")
    if last_read:
        lines.append(f"Last read passage excerpt: {last_read}")
    if source_title:
        lines.append(f"Active source: {source_title}.")
    if active_question:
        lines.append(f"Active question: {active_question}.")
    if last_title or last_summary:
        lines.append(f"Context from last answer: {last_title} - {last_summary}".strip(" -"))
    if selected:
        lines.append(f"Selected text excerpt: {selected}")
    lines.append("Common commands: " + ", ".join(COMMAND_HINTS) + ".")
    lines.append("Domain terms: " + ", ".join(LEXICON) + ".")
    return "\n".join(lines)[:1600]

