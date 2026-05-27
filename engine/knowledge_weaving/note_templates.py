"""Fallback note templates for Knowledge Weaving."""

from __future__ import annotations

import re
from typing import Any

from engine.knowledge_weaving.note_cleaner import clean_chat_residue


TERM_RE = re.compile(
    r"\b([A-ZĀĪŪḌḤṢṬẒʿ][\wĀāĪīŪūḌḍḤḥṢṣṬṭẒẓʿʾ'’\-]+|"
    r"[a-z]+[ʿʾāīūḍḥṣṭẓ][\wĀāĪīŪūḌḍḤḥṢṣṬṭẒẓʿʾ'’\-]*)\b"
)


def infer_note_type(*, hint: str, source_text: str, user_note: str, assistant_text: str) -> str:
    if hint and hint != "auto":
        return hint
    combined = f"{user_note}\n{assistant_text}\n{source_text}".lower()
    glossary_markers = ("translate", "term", "glossary", "what does", "arabic words", "vocabulary")
    if any(marker in combined for marker in glossary_markers):
        return "source_glossary"
    if "?" in user_note and len(assistant_text) < 2500:
        return "question_note"
    return "conversation_distillation" if assistant_text else "highlight_note"


def extract_terms(text: str, limit: int = 30) -> list[str]:
    seen: set[str] = set()
    terms: list[str] = []
    for match in TERM_RE.finditer(text):
        term = match.group(1).strip(".,;:()[]{}")
        if len(term) < 3 or term.lower() in {"the", "and", "this", "that", "zayn"}:
            continue
        key = term.lower()
        if key not in seen:
            seen.add(key)
            terms.append(term)
        if len(terms) >= limit:
            break
    return terms


def default_title(note_type: str, document_title: str, user_note: str, assistant_text: str) -> str:
    if note_type == "source_glossary":
        return f"Glossary for {document_title}".strip()
    if note_type == "highlight_note":
        return f"Highlight note from {document_title}".strip()
    first = next((line.strip("# ").strip() for line in f"{user_note}\n{assistant_text}".splitlines() if line.strip()), "")
    return (first[:80].rstrip(" .") or f"Distillation from {document_title}").strip()


def frontmatter(note_type: str, document_title: str, document_id: str | None, conversation_id: str | None) -> str:
    tag_type = note_type.replace("_note", "").replace("source_", "")
    lines = [
        "---",
        f"type: {tag_type}",
        "created_by: Zayn",
        f'source: {document_title}',
        f'source_note: {document_title}',
        "status: developing",
    ]
    if document_id:
        lines.append(f'zayn_document_id: "{document_id}"')
    if conversation_id:
        lines.append(f'zayn_conversation_id: "{conversation_id}"')
    lines.extend([
        "tags:",
        "  - zayn/weaved",
        f"  - note/{tag_type}",
        "---",
        "",
    ])
    return "\n".join(lines)


def build_fallback_markdown(
    *,
    note_type: str,
    title: str,
    document_title: str,
    document_id: str | None,
    conversation_id: str | None,
    selected_text: str,
    user_note: str,
    assistant_text: str,
    candidate_titles: list[str],
) -> str:
    cleaned_answer = clean_chat_residue(assistant_text).strip()
    fm = frontmatter(note_type, document_title, document_id, conversation_id)
    lines = [fm, f"# {title}", ""]
    lines.extend([
        f"Derived from work on [[{document_title}]].",
        "",
    ])
    if selected_text:
        lines.extend(["## Source Passage", "", f"> {selected_text[:1200].strip()}", ""])
    if user_note:
        lines.extend(["## Salim's Question or Note", "", user_note.strip(), ""])
    if note_type == "source_glossary":
        lines.extend(["## Core Pattern", ""])
        lines.append(
            "The important pattern is how the terms work together inside the source, "
            "not merely as isolated vocabulary."
        )
        if cleaned_answer:
            lines.extend(["", "## Source-Grounded Explanation", "", cleaned_answer, ""])
        lines.extend(["", "## Terms", ""])
        terms = extract_terms(f"{user_note}\n{cleaned_answer}\n{selected_text}")
        for term in terms[:20]:
            lines.extend([f"### {term}", ""])
            pattern = re.compile(rf"(^|\n)(?:#+\s*)?{re.escape(term)}\b.*?(?=\n#+\s|\n[A-ZĀĪŪ][^\n]{{0,60}}:\s|\Z)", re.I | re.S)
            match = pattern.search(cleaned_answer)
            if match:
                lines.append(match.group(0).strip())
            else:
                lines.append("Preserve this term from the source and refine its explanation during review.")
            lines.append("")
        lines.extend(["## Why these terms matter together", ""])
        lines.append(
            "Together, these terms show the conceptual vocabulary needed to read the source carefully."
        )
    else:
        lines.extend(["## Distilled Note", "", cleaned_answer or selected_text or user_note, ""])
    if candidate_titles:
        lines.extend(["", "## Related Existing Notes", ""])
        for title_item in candidate_titles[:8]:
            lines.append(f"- [[{title_item}]]")
    lines.extend(["", "## Possible Follow-up Notes", ""])
    lines.append(f"- How this source connects to [[{document_title}]]")
    return clean_chat_residue("\n".join(lines))


def plan_from_deepseek_json(data: dict[str, Any]) -> dict[str, Any]:
    """Normalize tolerant DeepSeek JSON into the expected plan shape."""
    data = dict(data)
    data.setdefault("note_type", "conversation_distillation")
    data.setdefault("note_type_reason", "")
    data.setdefault("title", "Distilled note")
    data.setdefault("existing_links_used", [])
    data.setdefault("new_link_suggestions", [])
    data.setdefault("links", [])
    data.setdefault("missing_note_plans", [])
    data.setdefault("source_note_updates", [])
    data.setdefault("reading_map_updates", [])
    data.setdefault("warnings", [])
    data.setdefault("confidence", "medium")
    data.setdefault("requires_user_review", True)
    if "markdown" in data:
        data["markdown"] = clean_chat_residue(str(data.get("markdown") or ""))
    return data


SEED_NOTE_FOLDERS: dict[str, str] = {
    "term": "02 Knowledge/Terms",
    "concept": "02 Knowledge/Concepts",
    "claim": "02 Knowledge/Claims",
    "question": "02 Knowledge/Questions",
    "person": "02 Knowledge/People",
    "framework": "02 Knowledge/Frameworks",
    "bridge": "02 Knowledge/Bridges",
}


def build_seed_term_note(*, title: str, source_title: str, context_excerpt: str = "", aliases: list[str] | None = None) -> str:
    alias_lines = "\n".join(f"  - {a}" for a in (aliases or [title.lower()]))
    context_block = f"- [[{source_title}]] — {context_excerpt[:300]}" if context_excerpt else f"- [[{source_title}]]"
    return "\n".join([
        "---",
        "type: term",
        "status: seed",
        "created_by: Zayn",
        "aliases:",
        alias_lines,
        "tags:",
        "  - knowledge/term",
        "  - zayn/weaved",
        "---",
        "",
        f"# {title}",
        "",
        "## Plain Meaning",
        "",
        f"{title} — definition to be expanded.",
        "",
        "## Current Grounding",
        "",
        f"This seed note was created from [[{source_title}]].",
        "",
        "## Seen in Sources",
        "",
        "<!-- ZAYN:SEEN_IN_SOURCES_START -->",
        context_block,
        "<!-- ZAYN:SEEN_IN_SOURCES_END -->",
        "",
        "## Related",
        "",
        "<!-- ZAYN:RELATED_START -->",
        "<!-- ZAYN:RELATED_END -->",
    ])


def build_seed_concept_note(*, title: str, source_title: str, context_excerpt: str = "") -> str:
    context_block = f"- [[{source_title}]] — {context_excerpt[:300]}" if context_excerpt else f"- [[{source_title}]]"
    return "\n".join([
        "---",
        "type: concept",
        "status: seed",
        "created_by: Zayn",
        "tags:",
        "  - knowledge/concept",
        "  - zayn/weaved",
        "---",
        "",
        f"# {title}",
        "",
        "## Core Idea",
        "",
        "...",
        "",
        "## Current Grounding",
        "",
        f"Created from [[{source_title}]].",
        "",
        "## Seen in Sources",
        "",
        "<!-- ZAYN:SEEN_IN_SOURCES_START -->",
        context_block,
        "<!-- ZAYN:SEEN_IN_SOURCES_END -->",
        "",
        "## Related",
        "",
        "<!-- ZAYN:RELATED_START -->",
        "<!-- ZAYN:RELATED_END -->",
    ])


def build_seed_note(*, title: str, note_type: str, source_title: str, context_excerpt: str = "", aliases: list[str] | None = None) -> str:
    if note_type in ("term", "term_note"):
        return build_seed_term_note(title=title, source_title=source_title, context_excerpt=context_excerpt, aliases=aliases)
    return build_seed_concept_note(title=title, source_title=source_title, context_excerpt=context_excerpt)
