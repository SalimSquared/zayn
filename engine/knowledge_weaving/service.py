"""Knowledge Weaving orchestration service."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from engine.knowledge_weaving import deepseek_client
from engine.knowledge_weaving.models import (
    ApplyWeaveRequest,
    ApplyWeaveResponse,
    WeaveDestination,
    WeaveNotePlan,
    WeavePreviewResponse,
    WeaveRequest,
)
from engine.knowledge_weaving.note_templates import (
    build_fallback_markdown,
    default_title,
    infer_note_type,
    plan_from_deepseek_json,
)
from engine.knowledge_weaving.obsidian_writer import (
    add_to_queue,
    apply_managed_updates,
    load_plan,
    plan_id,
    save_plan,
    write_note,
)
from engine.knowledge_weaving.prompt_builder import SYSTEM_PROMPT, build_user_prompt
from engine.knowledge_weaving.validation import validate_plan
from engine.knowledge_weaving.vault_index import document_folder_title, search_candidate_notes, vault_root
from engine.storage import conversation_store, document_store
from engine.storage.obsidian_workspace import safe_filename


def _message_context(document_id: str | None, conversation_id: str | None, message_id: str | None) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
    if not document_id or not conversation_id:
        return [], None
    conversation = conversation_store.get_conversation(document_id, conversation_id)
    if not conversation:
        return [], None
    messages = conversation.get("messages") or []
    target = next((msg for msg in messages if msg.get("id") == message_id), None) if message_id else None
    return messages, target


def _source_note_excerpts(document: dict[str, Any] | None) -> tuple[str, str]:
    root = vault_root()
    if root is None or not document:
        return "", ""
    base = root / "Documents" / document_folder_title(document)
    source = base / "Source.md"
    reading_map = base / "Reading Map.md"
    return (
        source.read_text(encoding="utf-8", errors="ignore")[:3000] if source.exists() else "",
        reading_map.read_text(encoding="utf-8", errors="ignore")[:3000] if reading_map.exists() else "",
    )


def _destination_for(
    *,
    request: WeaveRequest,
    note_type: str,
    title: str,
    document: dict[str, Any] | None,
) -> WeaveDestination:
    safe_title = safe_filename(title, "Woven Note")
    document_folder = document_folder_title(document or {})
    hint = request.destination_hint
    if hint == "document_glossary" or note_type == "source_glossary":
        return WeaveDestination(scope="document", folder="Glossaries", path=f"Documents/{document_folder}/Glossaries/{safe_title}.md")
    if hint == "knowledge_concepts" or note_type == "concept_note":
        return WeaveDestination(scope="knowledge", folder="Concepts", path=f"Knowledge/Concepts/{safe_title}.md")
    if hint == "knowledge_claims" or note_type == "claim_note":
        return WeaveDestination(scope="knowledge", folder="Claims", path=f"Knowledge/Claims/{safe_title}.md")
    if hint == "knowledge_questions" or note_type == "question_note":
        return WeaveDestination(scope="knowledge", folder="Questions", path=f"Knowledge/Questions/{safe_title}.md")
    if hint == "knowledge_bridges" or note_type == "bridge_note":
        return WeaveDestination(scope="knowledge", folder="Bridges", path=f"Knowledge/Bridges/{safe_title}.md")
    return WeaveDestination(scope="document", folder="Notes", path=f"Documents/{document_folder}/Notes/{safe_title}.md")


def _fallback_plan(request: WeaveRequest, document: dict[str, Any] | None, messages: list[dict[str, Any]], target: dict[str, Any] | None, candidates: list[Any]) -> WeaveNotePlan:
    selected_text = request.selected_context.text if request.selected_context else ""
    assistant_text = str((target or {}).get("content") or "")
    if not assistant_text:
        assistant_text = "\n\n".join(str(m.get("content") or "") for m in messages[-4:] if m.get("role") == "assistant")
    document_title = (document or {}).get("original_filename") or (document or {}).get("title") or "Untitled source"
    note_type = infer_note_type(
        hint=request.note_type_hint,
        source_text=selected_text,
        user_note=request.user_note,
        assistant_text=assistant_text,
    )
    title = default_title(note_type, document_title, request.user_note, assistant_text)
    destination = _destination_for(request=request, note_type=note_type, title=title, document=document)
    markdown = build_fallback_markdown(
        note_type=note_type,
        title=title,
        document_title=document_title,
        document_id=request.document_id,
        conversation_id=request.conversation_id,
        selected_text=selected_text,
        user_note=request.user_note,
        assistant_text=assistant_text,
        candidate_titles=[c.title for c in candidates],
    )
    return WeaveNotePlan(
        note_type=note_type,
        note_type_reason="Deterministic fallback selected the safest note type from the provided context.",
        title=title,
        destination=destination,
        source={
            "document_title": document_title,
            "source_note_title": document_title,
            "page_start": request.selected_context.page_start if request.selected_context else None,
            "page_end": request.selected_context.page_end if request.selected_context else None,
            "segment_ids": request.selected_context.segment_ids if request.selected_context else [],
        },
        existing_links_used=[],
        new_link_suggestions=[],
        markdown=markdown,
        source_note_updates=[
            {
                "target": "Source.md",
                "managed_section": "Notes Created From This Source",
                "operation": "append_link",
                "content": f"- [[{title}]]",
            }
        ],
        reading_map_updates=[],
        warnings=["DeepSeek was not used; Zayn generated a conservative local draft."],
        confidence="medium",
        requires_user_review=True,
    )


async def preview_weave_note(request: WeaveRequest) -> WeavePreviewResponse:
    document = document_store.get_manifest_entry(request.document_id) if request.document_id else None
    messages, target = _message_context(request.document_id, request.conversation_id, request.message_id)
    selected_text = request.selected_context.text if request.selected_context else ""
    assistant_text = str((target or {}).get("content") or "")
    query_text = "\n".join([selected_text, request.user_note, assistant_text, (document or {}).get("original_filename", "")])
    candidates = search_candidate_notes(query_text) if request.include_vault_candidates else []
    source_excerpt, reading_map_excerpt = _source_note_excerpts(document)
    plan: WeaveNotePlan
    warnings: list[str] = []
    if not deepseek_client.is_configured():
        raise deepseek_client.DeepSeekConfigurationError(
            "Knowledge Weaving needs DeepSeek configured before generating previews. "
            "Open Settings -> AI / Knowledge Weaving and add your DeepSeek key."
        )
    user_prompt = build_user_prompt(
        request=request,
        document=document,
        selected_text=selected_text,
        user_note=request.user_note,
        conversation_messages=messages,
        target_message=target,
        candidate_notes=candidates,
        source_note_excerpt=source_excerpt,
        reading_map_excerpt=reading_map_excerpt,
    )
    data = await deepseek_client.generate_json(SYSTEM_PROMPT, user_prompt)
    normalized = plan_from_deepseek_json(data)
    if "destination" not in normalized or not normalized["destination"].get("path"):
        normalized["destination"] = _destination_for(
            request=request,
            note_type=normalized["note_type"],
            title=normalized["title"],
            document=document,
        ).model_dump()
    plan = WeaveNotePlan(**normalized)
    existing_paths = {item.path for item in candidates}
    validation = validate_plan(plan, existing_paths)
    pid = plan_id()
    payload = {
        "plan_id": pid,
        "request": request.model_dump(),
        "document": document or {},
        "plan": plan.model_dump(),
        "validation": validation.model_dump(),
        "candidate_notes": [item.model_dump() for item in candidates],
    }
    save_plan(pid, payload)
    return WeavePreviewResponse(
        plan_id=pid,
        document_id=request.document_id,
        conversation_id=request.conversation_id,
        message_id=request.message_id,
        note_type=plan.note_type,
        title=plan.title,
        destination_path=plan.destination.path,
        markdown=plan.markdown,
        existing_links_used=plan.existing_links_used,
        new_link_suggestions=plan.new_link_suggestions,
        proposed_updates={
            "source_note_updates": plan.source_note_updates,
            "reading_map_updates": plan.reading_map_updates,
        },
        validation=validation,
        warnings=[*warnings, *validation.warnings],
        confidence=plan.confidence,
        candidate_notes=candidates,
    )


def _document_dir_from_plan(payload: dict[str, Any]) -> Path | None:
    root = vault_root()
    document = payload.get("document") or {}
    if root is None or not document:
        return None
    return root / "Documents" / document_folder_title(document)


def apply_weave_plan(request: ApplyWeaveRequest) -> ApplyWeaveResponse:
    payload = load_plan(request.plan_id)
    if not payload:
        raise ValueError("Knowledge Weaving plan not found.")
    plan = WeaveNotePlan(**payload["plan"])
    validation = validate_plan(plan, {item.get("path", "") for item in payload.get("candidate_notes", [])})
    if not validation.ok and request.apply_mode != "queue_only":
        return ApplyWeaveResponse(
            status="error",
            plan_id=request.plan_id,
            apply_mode=request.apply_mode,
            warnings=[*validation.warnings, *validation.errors],
        )
    if request.apply_mode == "queue_only":
        add_to_queue(request.plan_id, plan, payload)
        return ApplyWeaveResponse(plan_id=request.plan_id, apply_mode=request.apply_mode, queued=True, warnings=validation.warnings)
    created = [write_note(plan, confirm_overwrite=request.confirm_overwrite)]
    updated: list[str] = []
    if request.apply_mode == "create_note_and_update_maps":
        document_dir = _document_dir_from_plan(payload)
        if document_dir:
            updated = apply_managed_updates(document_dir, plan)
    return ApplyWeaveResponse(
        plan_id=request.plan_id,
        apply_mode=request.apply_mode,
        created_files=created,
        updated_files=updated,
        warnings=validation.warnings,
    )


def get_plan(plan_id_value: str) -> dict[str, Any] | None:
    return load_plan(plan_id_value)


def get_queue() -> list[dict[str, Any]]:
    from engine.knowledge_weaving.obsidian_writer import _read_queue

    return _read_queue()
