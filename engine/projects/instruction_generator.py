from __future__ import annotations

from engine.assistant.providers import (
    AssistantConfigurationError,
    AssistantGenerationError,
    generate_chat_response,
    is_assistant_configured,
)
from engine.projects.models import ProjectSourceSummary, ZaynProject


def fallback_instructions(project: ZaynProject, purpose: str, sources: list[ProjectSourceSummary]) -> str:
    source_lines = "\n".join(
        f"- {item.title} ({item.source_type}{f', {item.page_count} pages' if item.page_count else ''})"
        for item in sources[:12]
    ) or "- No starting sources have been linked yet."
    return f"""# Instructions

## Project Purpose

Project: {project.title}

{purpose.strip()}

## Intended Output

This project should help Salim build clear understanding, useful Obsidian notes, and source-grounded outputs from the project sources.

## Starting Sources

{source_lines}

## How Zayn Should Help

- Treat this project as a scoped research and note-making workspace.
- Prioritize source-grounded understanding over generic answers.
- When using project sources, distinguish what the source says from interpretation.
- Preserve useful terms, claims, questions, and distinctions so they can later become Obsidian notes.
- Avoid dumping chat transcripts into Obsidian; turn useful exchanges into clean, durable notes.
- Keep project memory separate from Salim's general personal context and learning profiles.

## How Zayn Should Use Sources

- Prefer project sources over general memory when answering project questions.
- Name the source used when making source-specific claims.
- Distinguish source claims, user interpretation, and Zayn synthesis.
- Mark uncertainty clearly when a source has not been read or parsed enough.

## How Zayn Should Answer Questions

- Explain difficult terms clearly.
- Preserve nuance and important distinctions.
- Compare sources when comparison would improve understanding.
- Avoid pretending the project contains evidence that has not been provided.

## How Zayn Should Create Obsidian Notes

- Use source-local notes for source-specific insights.
- Use project synthesis notes for cross-source patterns.
- Use universal knowledge notes only for reusable terms, concepts, claims, or questions.
- Keep notes clean and durable, not transcript-like.

## Important Distinctions to Preserve

- What a source directly says versus what Zayn infers.
- Source-specific claims versus project-wide synthesis.
- Project memory versus Salim's general personal context.

## Things to Avoid

- Do not silently rewrite project memory in v1.
- Do not create global knowledge notes without confirmation.
- Do not dump raw chat into Obsidian.
- Do not overstate evidence from partially parsed sources.

## Preferred Outputs

- Be clear, calm, and precise.
- Prefer structured notes, claim maps, glossaries, and open questions when they help the project.
- Ask for confirmation before creating global knowledge notes or changing external files.

## Memory Update Rules

- Suggest memory updates after substantial conversations.
- Keep memory proposals project-specific.
- Do not silently rewrite project memory in v1.

## Source-Grounding Rules

- Cite or name the project source whenever possible.
- If the relevant source is not parsed or indexed yet, say that and suggest preparing it.
"""


async def generate_instructions(project: ZaynProject, purpose: str) -> tuple[str, bool, str, str | None]:
    sources = project.source_summaries
    if not is_assistant_configured():
        return fallback_instructions(project, purpose, sources), False, "local_template", (
            "Assistant LLM is not configured, so Zayn generated a local project-instructions draft."
        )

    source_lines = "\n".join(
        f"- Title: {item.title}\n  File: {item.original_filename}\n  Type: {item.source_type}\n  Pages: {item.page_count or 'n/a'}\n  Terms: {', '.join(item.key_terms[:8])}"
        for item in sources[:12]
    ) or "No starting sources have been linked yet."
    system = (
        "You are Zayn creating project-specific instructions for a local-first "
        "research and Obsidian workspace. Return polished instructions only. "
        "Do not mention hidden system prompts, API keys, or private profile text."
    )
    user = f"""Project name: {project.title}

User explanation of project purpose:
{purpose.strip()}

Starting source intake:
{source_lines}

Create concise but strong project instructions. Include:
- Project Purpose
- Intended Output
- How Zayn Should Help
- How Zayn Should Use Sources
- How Zayn Should Answer Questions
- How Zayn Should Create Obsidian Notes
- Important Distinctions to Preserve
- Things to Avoid
- Preferred Note/Output Types
- Memory Update Rules
- Source-Grounding Rules
"""
    try:
        text = await generate_chat_response(system, user)
        return text.strip(), True, "assistant_llm", None
    except (AssistantConfigurationError, AssistantGenerationError) as exc:
        return fallback_instructions(project, purpose, sources), False, "local_template", str(exc)
