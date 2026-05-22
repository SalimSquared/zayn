"""Coverage-aware document context for Zayn assistant responses."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from engine.db.repository import search_document_segments
from engine.paths import DATA_DIR
from engine.storage import document_store

DOCUMENT_MAP_DIR = DATA_DIR / "document_maps"
MAX_CONTEXT_CHARS = 14000
MAX_SEGMENT_CHARS = 900

BOILERPLATE_PATTERNS = (
    "isbn",
    "copyright",
    "all rights reserved",
    "publisher",
    "published by",
    "printed in",
    "library of congress",
    "cataloguing",
    "cataloging",
    "doi:",
    "www.",
    "http",
    "table of contents",
    "contents",
    "bibliography",
    "references",
)

BROAD_QUERY_PATTERNS = (
    "what is this document",
    "what is this book",
    "what is it about",
    "what's it about",
    "summarize the document",
    "summarise the document",
    "summarize this document",
    "summarise this document",
    "summarize this book",
    "summarise this book",
    "main argument",
    "main point",
    "benefit of this document",
    "benefit of the document",
    "what should i pay attention",
    "give me an overview",
    "overview of",
)

SECTION_QUERY_PATTERNS = (
    "this section",
    "current section",
    "first section",
    "chapter",
    "pages ",
    "page ",
)


@dataclass
class DocumentContextResult:
    context_text: str
    included_ids: list[str]
    retrieved_ids: list[str]
    strategy: str
    reason: str
    coverage: dict[str, Any]
    document_map: dict[str, Any] | None
    section_summary_count: int
    supporting_segment_count: int
    low_information_context: bool


def _map_path(document_id: str) -> Path:
    return DOCUMENT_MAP_DIR / f"{document_id}.json"


def _clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip())


def _segment_text(segment: dict[str, Any]) -> str:
    return _clean_text(
        segment.get("clean_tts_text")
        or segment.get("display_text")
        or segment.get("original_text")
        or ""
    )


def _is_boilerplate(text: str) -> bool:
    cleaned = _clean_text(text).lower()
    if not cleaned:
        return True
    words = re.findall(r"\w+", cleaned)
    if len(words) <= 4:
        return True
    return any(pattern in cleaned for pattern in BOILERPLATE_PATTERNS)


def _is_substantive(segment: dict[str, Any]) -> bool:
    if segment.get("is_skipped"):
        return False
    text = _segment_text(segment)
    if _is_boilerplate(text):
        return False
    return len(re.findall(r"\w+", text)) >= 7


def is_low_information_context(segments: list[dict[str, Any]]) -> bool:
    if not segments:
        return True
    substantive = [segment for segment in segments if _is_substantive(segment)]
    if len(substantive) < max(2, min(4, len(segments) // 3)):
        return True
    words = sum(len(re.findall(r"\w+", _segment_text(segment))) for segment in substantive)
    if words < 25:
        return True
    first_pages = [
        int(segment.get("page_number") or 0)
        for segment in segments
        if str(segment.get("page_number") or "").isdigit()
    ]
    if first_pages and max(first_pages) <= 2 and len(substantive) <= 3:
        return True
    return False


def _virtual_normal_section(entry: dict[str, Any], parsed: dict[str, Any]) -> dict[str, Any]:
    page_count = int(entry.get("page_count") or parsed.get("document", {}).get("page_count") or 0)
    return {
        "section_id": "full_document",
        "document_id": entry["document_id"],
        "index": 0,
        "page_start": 1,
        "page_end": page_count,
        "parser": entry.get("parser", ""),
        "status": "ready",
        "segment_count": len(parsed.get("segments", [])),
        "block_count": sum(len(page.get("blocks", [])) for page in parsed.get("pages", [])),
        "error_message": None,
        "extracted_json_path": entry.get("extracted_json_path", ""),
        "created_at": entry.get("created_at"),
        "updated_at": entry.get("updated_at") or entry.get("created_at"),
    }


def get_document_coverage(document_id: str) -> dict[str, Any]:
    entry = document_store.get_manifest_entry(document_id)
    if not entry:
        raise ValueError(f"Document not found: {document_id}")

    manifest = document_store.load_section_manifest(document_id)
    if manifest:
        sections = manifest.get("sections") or []
        ready = [section for section in sections if section.get("status") == "ready"]
        failed = [section for section in sections if section.get("status") == "failed"]
        pending = [
            section for section in sections
            if section.get("status") in {"pending", "parsing"}
        ]
        parsed_pages = sum(
            max(0, int(section.get("page_end") or 0) - int(section.get("page_start") or 0) + 1)
            for section in ready
        )
        page_count = int(manifest.get("page_count") or entry.get("page_count") or 0)
        active = document_store.active_section(document_id)
        segments_available = sum(int(section.get("segment_count") or 0) for section in ready)
        first_content = _first_content_section(document_id, ready)
        return {
            "document_id": document_id,
            "page_count": page_count,
            "import_mode": manifest.get("import_mode", "large_document"),
            "total_sections": len(sections),
            "parsed_sections_count": len(ready),
            "ready_sections": ready,
            "failed_sections": failed,
            "pending_sections": pending,
            "first_content_section": first_content,
            "total_segments_available": segments_available,
            "current_section": active,
            "parser_status": manifest.get("parser_status"),
            "section_size_pages": manifest.get("section_size_pages"),
            "parsed_page_count": parsed_pages,
            "coverage_percent": round((parsed_pages / page_count) * 100, 1) if page_count else 0,
            "is_fully_parsed": page_count > 0 and parsed_pages >= page_count,
        }

    parsed = document_store.load_extracted_json(entry["extracted_json_path"])
    section = _virtual_normal_section(entry, parsed)
    page_count = int(section["page_end"] or 0)
    return {
        "document_id": document_id,
        "page_count": page_count,
        "import_mode": "normal",
        "total_sections": 1,
        "parsed_sections_count": 1,
        "ready_sections": [section],
        "failed_sections": [],
        "pending_sections": [],
        "first_content_section": section,
        "total_segments_available": len([s for s in parsed.get("segments", []) if not s.get("is_skipped")]),
        "current_section": section,
        "parser_status": "ready",
        "section_size_pages": page_count,
        "parsed_page_count": page_count,
        "coverage_percent": 100,
        "is_fully_parsed": True,
    }


def _load_section_segments(document_id: str, section: dict[str, Any]) -> list[dict[str, Any]]:
    if section.get("section_id") == "full_document":
        entry = document_store.get_manifest_entry(document_id)
        if not entry:
            return []
        parsed = document_store.load_extracted_json(entry["extracted_json_path"])
    else:
        parsed = document_store.load_section_json(document_id, section["section_id"]) or {}
    return [segment for segment in parsed.get("segments", []) if not segment.get("is_skipped")]


def _first_content_section(document_id: str, ready_sections: list[dict[str, Any]]) -> dict[str, Any] | None:
    for section in ready_sections:
        segments = _load_section_segments(document_id, section)
        if not is_low_information_context(segments[:16]):
            return section
    return ready_sections[0] if ready_sections else None


def _section_map_entry(document_id: str, section: dict[str, Any]) -> dict[str, Any]:
    segments = [segment for segment in _load_section_segments(document_id, section) if _is_substantive(segment)]
    heading = ""
    for segment in segments[:12]:
        text = _segment_text(segment)
        words = text.split()
        if 2 <= len(words) <= 14 and len(text) <= 100:
            heading = text
            break
    if not heading and segments:
        heading = _segment_text(segments[0])[:90]

    key_segments = []
    for segment in segments[:8]:
        text = _segment_text(segment)
        if not text:
            continue
        key_segments.append({
            "segment_id": segment.get("id", ""),
            "page_number": segment.get("page_number"),
            "text": text[:MAX_SEGMENT_CHARS],
        })
    summary = " ".join(item["text"] for item in key_segments[:4])
    return {
        "section_id": section.get("section_id"),
        "page_start": section.get("page_start"),
        "page_end": section.get("page_end"),
        "status": section.get("status"),
        "heading": heading or f"Pages {section.get('page_start')}-{section.get('page_end')}",
        "summary": summary[:1800],
        "key_segments": key_segments,
        "segment_count": section.get("segment_count", 0),
        "parser": section.get("parser", ""),
    }


def build_document_map(document_id: str) -> dict[str, Any]:
    coverage = get_document_coverage(document_id)
    sections = [_section_map_entry(document_id, section) for section in coverage["ready_sections"]]
    payload = {
        "document_id": document_id,
        "page_count": coverage["page_count"],
        "import_mode": coverage["import_mode"],
        "parsed_page_count": coverage["parsed_page_count"],
        "is_fully_parsed": coverage["is_fully_parsed"],
        "sections": sections,
        "updated_at": document_store.utc_now_iso(),
    }
    DOCUMENT_MAP_DIR.mkdir(parents=True, exist_ok=True)
    _map_path(document_id).write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return payload


def load_document_map(document_id: str) -> dict[str, Any] | None:
    path = _map_path(document_id)
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None


def ensure_document_map(document_id: str) -> dict[str, Any]:
    existing = load_document_map(document_id)
    coverage = get_document_coverage(document_id)
    if existing and existing.get("parsed_page_count") == coverage.get("parsed_page_count"):
        return existing
    return build_document_map(document_id)


def choose_document_context_strategy(
    user_message: str,
    document_id: str,
    selected_segment_id: str | None = None,
) -> dict[str, Any]:
    coverage = get_document_coverage(document_id)
    text = (user_message or "").lower()
    if selected_segment_id:
        strategy = "specific"
        reason = "A passage is selected."
    elif any(pattern in text for pattern in BROAD_QUERY_PATTERNS):
        strategy = "whole_document"
        reason = "The user asked for document-level orientation."
    elif any(pattern in text for pattern in SECTION_QUERY_PATTERNS):
        strategy = "section"
        reason = "The user asked about a section/page range."
    else:
        strategy = "specific"
        reason = "The user asked a targeted question."

    if strategy == "whole_document" and not coverage["ready_sections"]:
        strategy = "insufficient_coverage"
        reason = "No parsed sections are ready."
    return {
        "strategy": strategy,
        "reason": reason,
        "coverage": coverage,
    }


def _coverage_text(coverage: dict[str, Any]) -> str:
    if coverage["is_fully_parsed"]:
        return f"Coverage: {coverage['parsed_page_count']}/{coverage['page_count']} pages parsed."
    ready_ranges = [
        f"{section.get('page_start')}-{section.get('page_end')}"
        for section in coverage.get("ready_sections", [])
    ]
    ranges = ", ".join(ready_ranges[:5]) or "none"
    return (
        f"Coverage: pages {ranges} parsed of {coverage['page_count']} total "
        f"({coverage['parsed_sections_count']}/{coverage['total_sections']} sections ready)."
    )


def _add_piece(
    pieces: list[str],
    included_ids: list[str],
    seen: set[str],
    label: str,
    text: str,
    segment_id: str = "",
) -> bool:
    clean = _clean_text(text)
    if not clean:
        return True
    if segment_id and segment_id in seen:
        return True
    next_piece = f"{label} {clean}"
    current = sum(len(piece) for piece in pieces)
    if current + len(next_piece) > MAX_CONTEXT_CHARS:
        return False
    pieces.append(next_piece)
    if segment_id:
        seen.add(segment_id)
        included_ids.append(segment_id)
    return True


def _specific_context(
    document_id: str,
    question: str,
    selected_segment_id: str | None,
    coverage: dict[str, Any],
) -> tuple[list[str], list[str], list[str], bool]:
    pieces: list[str] = [_coverage_text(coverage)]
    included: list[str] = []
    retrieved: list[str] = []
    seen: set[str] = set()
    selected = document_store.find_segment(document_id, selected_segment_id) if selected_segment_id else None
    if selected:
        _add_piece(pieces, included, seen, f"[Selected {selected.get('id')}] [Page {selected.get('page_number')}]", _segment_text(selected), selected.get("id", ""))
    results = search_document_segments(document_id, question, limit=12) if question else []
    result_segments: list[dict[str, Any]] = []
    for result in results:
        retrieved.append(result.get("segment_id", ""))
        segment = document_store.find_segment(document_id, result.get("segment_id", "")) or {
            "id": result.get("segment_id", ""),
            "page_number": result.get("page_number"),
            "original_text": result.get("text", ""),
        }
        result_segments.append(segment)
        if not _add_piece(
            pieces,
            included,
            seen,
            f"[{segment.get('id')}] [Page {segment.get('page_number', '')}]",
            _segment_text(segment),
            segment.get("id", ""),
        ):
            break
    low_info = is_low_information_context(result_segments)
    return pieces, included, retrieved, low_info


def _section_context(document_id: str, coverage: dict[str, Any]) -> tuple[list[str], list[str]]:
    section = coverage.get("current_section") or coverage.get("first_content_section")
    pieces = [_coverage_text(coverage)]
    included: list[str] = []
    seen: set[str] = set()
    if not section:
        return pieces, included
    pieces.append(
        f"Current section: pages {section.get('page_start')}-{section.get('page_end')} "
        f"({section.get('status')}, parser={section.get('parser') or 'unknown'})."
    )
    for segment in _load_section_segments(document_id, section):
        if _is_substantive(segment):
            if not _add_piece(
                pieces,
                included,
                seen,
                f"[{segment.get('id')}] [Page {segment.get('page_number', '')}]",
                _segment_text(segment),
                segment.get("id", ""),
            ):
                break
    return pieces, included


def _whole_document_context(
    document_id: str,
    coverage: dict[str, Any],
) -> tuple[list[str], list[str], dict[str, Any], int, int]:
    doc_map = ensure_document_map(document_id)
    pieces = [_coverage_text(coverage), "Document map from parsed sections:"]
    included: list[str] = []
    seen: set[str] = set()
    section_summary_count = 0
    supporting_count = 0
    for section in doc_map.get("sections", []):
        if section.get("status") != "ready":
            continue
        section_summary_count += 1
        summary = section.get("summary") or ""
        label = (
            f"[Section {section.get('section_id')}] "
            f"Pages {section.get('page_start')}-{section.get('page_end')} "
            f"Heading: {section.get('heading') or 'Untitled'}."
        )
        if not _add_piece(pieces, included, seen, label, summary):
            break
        for key in (section.get("key_segments") or [])[:2]:
            seg_id = key.get("segment_id") or ""
            if _add_piece(
                pieces,
                included,
                seen,
                f"[{seg_id}] [Page {key.get('page_number', '')}]",
                key.get("text") or "",
                seg_id,
            ):
                supporting_count += 1
    return pieces, included, doc_map, section_summary_count, supporting_count


def build_document_context(
    *,
    document_id: str,
    question: str,
    active_segment_id: str | None = None,
) -> DocumentContextResult:
    choice = choose_document_context_strategy(question, document_id, active_segment_id)
    coverage = choice["coverage"]
    strategy = choice["strategy"]
    doc_map: dict[str, Any] | None = None
    retrieved: list[str] = []
    section_summary_count = 0
    supporting_count = 0
    low_info = False

    if strategy == "whole_document":
        pieces, included, doc_map, section_summary_count, supporting_count = _whole_document_context(document_id, coverage)
    elif strategy == "section":
        pieces, included = _section_context(document_id, coverage)
    elif strategy == "insufficient_coverage":
        pieces = [_coverage_text(coverage), "No parsed document sections are ready yet."]
        included = []
    else:
        pieces, included, retrieved, low_info = _specific_context(document_id, question, active_segment_id, coverage)
        if low_info and coverage.get("ready_sections"):
            map_pieces, map_ids, doc_map, section_summary_count, supporting_count = _whole_document_context(document_id, coverage)
            pieces.extend(["Retrieved context looked like front matter, so Zayn expanded to the document map.", *map_pieces])
            included.extend([seg_id for seg_id in map_ids if seg_id not in included])
            strategy = "whole_document"
            choice["reason"] = "Initial retrieval was low-information front matter, so Zayn expanded to the document map."

    return DocumentContextResult(
        context_text="\n".join(pieces).strip(),
        included_ids=included,
        retrieved_ids=retrieved,
        strategy=strategy,
        reason=choice["reason"],
        coverage=coverage,
        document_map=doc_map,
        section_summary_count=section_summary_count,
        supporting_segment_count=supporting_count,
        low_information_context=low_info,
    )
