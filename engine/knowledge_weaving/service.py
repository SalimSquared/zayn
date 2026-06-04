"""Knowledge Weaving orchestration service."""

from __future__ import annotations

import json
import re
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
    build_seed_note,
    default_title,
    infer_note_type,
    plan_from_deepseek_json,
    SEED_NOTE_FOLDERS,
)
from engine.knowledge_weaving.obsidian_writer import (
    add_to_queue,
    apply_managed_updates,
    append_link_to_managed_section,
    append_managed_section,
    load_plan,
    plan_id,
    save_plan,
    update_plan_status,
    write_note,
)
from engine.knowledge_weaving.link_resolver import resolve_all_links, parse_wikilinks
from engine.knowledge_weaving.prompt_builder import SYSTEM_PROMPT, build_user_prompt
from engine.knowledge_weaving.validation import validate_plan
from engine.knowledge_weaving.vault_index import document_folder_title, search_candidate_notes, vault_root
from engine.projects import store as project_store
from engine.projects.obsidian_project_writer import project_source_pack_relative
from engine.storage import conversation_store, document_store
from engine.storage.obsidian_workspace import safe_filename, clean_source_title, source_note_path as get_source_note_path


def _message_context(
    document_id: str | None,
    conversation_id: str | None,
    message_id: str | None,
    project_id: str | None = None,
) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
    if project_id and conversation_id:
        conversation = conversation_store.get_project_conversation(project_id, conversation_id)
        if not conversation:
            return [], None
        messages = conversation.get("messages") or []
        target = next((msg for msg in messages if msg.get("id") == message_id), None) if message_id else None
        return messages, target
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
    folder_title = document_folder_title(document)
    # New structure: source note INSIDE companion folder
    source_note = root / "01 Sources" / folder_title / f"{folder_title}.md"
    reading_map = root / "01 Sources" / folder_title / "Reading Map.md"
    # Old structure fallbacks (sibling note, then Documents/)
    if not source_note.exists():
        old_sibling = root / "01 Sources" / f"{folder_title}.md"
        if old_sibling.exists():
            source_note = old_sibling
    if not source_note.exists():
        old = root / "Documents" / folder_title / "Source.md"
        if old.exists():
            source_note = old
    if not reading_map.exists():
        old_rm = root / "Documents" / folder_title / "Reading Map.md"
        if old_rm.exists():
            reading_map = old_rm
    return (
        source_note.read_text(encoding="utf-8", errors="ignore")[:3000] if source_note.exists() else "",
        reading_map.read_text(encoding="utf-8", errors="ignore")[:3000] if reading_map.exists() else "",
    )


def _extract_link_context(markdown: str, term: str, max_len: int = 200) -> str:
    """Extract a short context snippet around where a term/wikilink appears in markdown."""
    text = markdown
    # Try wikilink form first, then plain term
    for needle in (f"[[{term}", term):
        idx = text.lower().find(needle.lower())
        if idx != -1:
            start = max(0, idx - 80)
            end = min(len(text), idx + len(needle) + 200)
            snippet = text[start:end]
            snippet = re.sub(r"\s+", " ", snippet).strip()
            # Skip if we landed in frontmatter
            if snippet.startswith("---") or "created_by:" in snippet[:40]:
                continue
            # Strip leading/trailing wikilink noise
            snippet = re.sub(r"^[\[\]#\-\s]+", "", snippet).strip()
            return snippet[:max_len]
    return ""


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
    project = project_store.get_project(request.project_id) if request.project_id else None
    if project:
        active_document_id = request.active_document_id or request.document_id
        active_source = next((item for item in project.source_summaries if item.document_id == active_document_id), None)
        if hint in {"project_synthesis"}:
            return WeaveDestination(scope="document", folder="Syntheses", path=f"{project.vault_path}/Syntheses/{safe_title}.md")
        if hint in {"project_question"}:
            return WeaveDestination(scope="document", folder="Questions", path=f"{project.vault_path}/Questions/{safe_title}.md")
        if hint in {"project_output"}:
            return WeaveDestination(scope="document", folder="Outputs", path=f"{project.vault_path}/Outputs/{safe_title}.md")
        if hint in {"universal_knowledge"}:
            return WeaveDestination(scope="knowledge", folder="Concepts", path=f"02 Knowledge/Concepts/{safe_title}.md")
        if active_source and (hint in {"project_source_glossary"} or note_type == "source_glossary"):
            folder = project_source_pack_relative(project, active_source)
            return WeaveDestination(scope="document", folder="Glossaries", path=f"{folder}/Glossaries/{safe_title}.md")
        if active_source and hint in {"project_source_note", "auto"}:
            folder = project_source_pack_relative(project, active_source)
            return WeaveDestination(scope="document", folder="Notes", path=f"{folder}/Notes/{safe_title}.md")
        if note_type == "question_note":
            return WeaveDestination(scope="document", folder="Questions", path=f"{project.vault_path}/Questions/{safe_title}.md")
        if note_type in {"claim_note", "conversation_distillation", "highlight_note"}:
            return WeaveDestination(scope="document", folder="Syntheses", path=f"{project.vault_path}/Syntheses/{safe_title}.md")
    if hint == "document_glossary" or note_type == "source_glossary":
        return WeaveDestination(scope="document", folder="Glossaries", path=f"01 Sources/{document_folder}/Glossaries/{safe_title}.md")
    if hint == "universal_knowledge":
        return WeaveDestination(scope="knowledge", folder="Concepts", path=f"02 Knowledge/Concepts/{safe_title}.md")
    if hint == "knowledge_concepts" or note_type == "concept_note":
        return WeaveDestination(scope="knowledge", folder="Concepts", path=f"02 Knowledge/Concepts/{safe_title}.md")
    if hint == "knowledge_claims" or note_type == "claim_note":
        return WeaveDestination(scope="knowledge", folder="Claims", path=f"02 Knowledge/Claims/{safe_title}.md")
    if hint == "knowledge_questions" or note_type == "question_note":
        return WeaveDestination(scope="knowledge", folder="Questions", path=f"02 Knowledge/Questions/{safe_title}.md")
    if hint == "knowledge_bridges" or note_type == "bridge_note":
        return WeaveDestination(scope="knowledge", folder="Bridges", path=f"02 Knowledge/Bridges/{safe_title}.md")
    return WeaveDestination(scope="document", folder="Notes", path=f"01 Sources/{document_folder}/Notes/{safe_title}.md")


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
                "target": f"01 Sources/{document_folder_title(document or {})}/{document_folder_title(document or {})}.md",
                "managed_section": "Notes From This Source",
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
    effective_document_id = request.document_id or request.active_document_id
    document = document_store.get_manifest_entry(effective_document_id) if effective_document_id else None
    messages, target = _message_context(request.document_id, request.conversation_id, request.message_id, request.project_id)
    selected_text = request.selected_context.text if request.selected_context else ""
    assistant_text = str((target or {}).get("content") or "")
    query_text = "\n".join([selected_text, request.user_note, assistant_text, (document or {}).get("original_filename", "")])
    candidates = search_candidate_notes(query_text) if request.include_vault_candidates else []
    source_excerpt, reading_map_excerpt = _source_note_excerpts(document)
    plan: WeaveNotePlan
    warnings: list[str] = []
    if deepseek_client.is_configured():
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
    else:
        plan = _fallback_plan(request, document, messages, target, candidates)
        warnings.append(
            "DeepSeek is not configured. Zayn generated a conservative local preview; review before applying."
        )
    existing_paths = {item.path for item in candidates}
    validation = validate_plan(plan, existing_paths)
    pid = plan_id()

    # Run link resolution on the proposed markdown
    from engine.knowledge_weaving.vault_index import build_vault_index
    vault_entries = build_vault_index() if request.include_vault_candidates else []
    resolved = resolve_all_links(plan.markdown, index_entries=vault_entries)

    # Populate missing_note_plans from plan if DeepSeek provided them
    missing_plans = []
    for mp in plan.missing_note_plans:
        if not mp.path:
            folder = SEED_NOTE_FOLDERS.get(mp.note_type, "02 Knowledge/Concepts")
            mp = mp.model_copy(update={"path": f"{folder}/{safe_filename(mp.title, 'Note')}.md"})
        missing_plans.append(mp)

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
        resolved_links=resolved,
        missing_note_plans=missing_plans,
    )


def _document_dir_from_plan(payload: dict[str, Any]) -> Path | None:
    root = vault_root()
    document = payload.get("document") or {}
    if root is None or not document:
        return None
    folder_title = document_folder_title(document)
    return root / "01 Sources" / folder_title


def apply_weave_plan(request: ApplyWeaveRequest) -> ApplyWeaveResponse:
    from engine.knowledge_weaving.validation import absolute_destination
    from engine.knowledge_weaving.knowledge_registry import register_note, get_canonical
    from engine.storage.obsidian_workspace import ensure_document_workspace

    payload = load_plan(request.plan_id)
    if not payload:
        raise ValueError("Knowledge Weaving plan not found.")

    # Idempotency: return early if already applied
    if payload.get("status") == "applied" and request.apply_mode != "queue_only":
        return ApplyWeaveResponse(
            status="already_applied",
            plan_id=request.plan_id,
            apply_mode=request.apply_mode,
            created_files=payload.get("created_files", []),
            updated_files=payload.get("updated_files", []),
            already_applied=True,
        )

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
        update_plan_status(request.plan_id, "queued")
        return ApplyWeaveResponse(plan_id=request.plan_id, apply_mode=request.apply_mode, queued=True, warnings=validation.warnings)

    # Ensure source note and companion folder exist before writing the note
    document = payload.get("document") or {}
    if document:
        try:
            ensure_document_workspace(document)
        except Exception:
            pass

    created = [write_note(plan, confirm_overwrite=request.confirm_overwrite)]
    updated: list[str] = []
    if request.apply_mode == "create_note_and_update_maps":
        document_dir = _document_dir_from_plan(payload)
        if document_dir:
            updated = apply_managed_updates(document_dir, plan)

    # Clean document title (strips .pdf, normalizes) for use in links and Seen in Sources
    raw_doc_title = (document or {}).get("original_filename") or (document or {}).get("title") or "Untitled"
    clean_doc_title = clean_source_title(raw_doc_title)
    folder_title = document_folder_title(document or {})

    # Handle seed note creation for missing links
    created_seed_notes: list[str] = []
    missing_actions = request.missing_link_actions or {}
    for missing_plan in plan.missing_note_plans:
        action = missing_actions.get(missing_plan.title, "")
        if action != "create_seed_note" and missing_plan.note_type != "term":
            continue
        if action in ("leave_unresolved", "queue", "reject"):
            continue
        resolved_path = missing_plan.path
        if not resolved_path:
            folder = SEED_NOTE_FOLDERS.get(missing_plan.note_type, "02 Knowledge/Concepts")
            resolved_path = f"{folder}/{safe_filename(missing_plan.title, 'Note')}.md"
        try:
            seed_path = absolute_destination(resolved_path)
            if not seed_path.exists():
                seed_path.parent.mkdir(parents=True, exist_ok=True)
                context_excerpt = _extract_link_context(plan.markdown, missing_plan.title)
                seed_md = build_seed_note(
                    title=missing_plan.title,
                    note_type=missing_plan.note_type,
                    source_title=clean_doc_title,
                    context_excerpt=context_excerpt,
                    aliases=missing_plan.aliases,
                )
                seed_path.write_text(seed_md, encoding="utf-8")
                created_seed_notes.append(str(seed_path))
                register_note(
                    title=missing_plan.title,
                    path=resolved_path,
                    note_type=missing_plan.note_type,
                    aliases=missing_plan.aliases,
                )
            # Update source hub Knowledge Links section
            document_dir = _document_dir_from_plan(payload)
            if document_dir is not None:
                source_hub = document_dir / f"{document_dir.name}.md"
                if source_hub.exists():
                    append_link_to_managed_section(source_hub, "Knowledge Links", f"- [[{missing_plan.title}]]")
        except Exception:
            pass

    # Update existing universal notes' "Seen in Sources" with descriptive context
    for raw_link in parse_wikilinks(plan.markdown):
        reg = get_canonical(raw_link)
        if not reg or not reg.get("path"):
            continue
        try:
            vr = vault_root()
            if vr is None:
                continue
            existing_note = vr / reg["path"]
            if not existing_note.exists():
                continue
            existing_text = existing_note.read_text(encoding="utf-8", errors="ignore")
            # Use clean title for link; skip if already referenced
            if f"[[{clean_doc_title}]]" in existing_text:
                continue
            context = _extract_link_context(plan.markdown, raw_link)
            if context:
                seen_content = f"- [[{clean_doc_title}]] — {context}"
            else:
                seen_content = f"- [[{clean_doc_title}]]"
            append_link_to_managed_section(existing_note, "Seen in Sources", seen_content)
        except Exception:
            pass

    # Project-aware managed updates.
    request_payload = payload.get("request") or {}
    project_id = request_payload.get("project_id")
    project = project_store.get_project(project_id) if project_id else None
    if project:
        try:
            vr = vault_root()
            project_note = vr / project.project_note_path if vr else None
            note_link = f"- [[{Path(plan.destination.path).stem}]]"
            destination = plan.destination.path
            if project_note and project_note.exists():
                if f"{project.vault_path}/Syntheses/" in destination:
                    append_link_to_managed_section(project_note, "Syntheses", note_link)
                    updated.append(str(project_note))
                elif f"{project.vault_path}/Questions/" in destination:
                    append_link_to_managed_section(project_note, "Open Questions", note_link)
                    updated.append(str(project_note))
                elif f"{project.vault_path}/Outputs/" in destination:
                    append_link_to_managed_section(project_note, "Outputs", note_link)
                    updated.append(str(project_note))
            if vr and f"{project.vault_path}/Sources/" in destination:
                parts = Path(destination).parts
                if "Sources" in parts:
                    source_index = parts.index("Sources")
                    if len(parts) > source_index + 1:
                        source_folder = Path(*parts[:source_index + 2])
                        source_hub = vr / source_folder / f"{source_folder.name}.md"
                        if source_hub.exists():
                            section = "Glossaries" if "/Glossaries/" in destination else "Notes From This Source"
                            append_link_to_managed_section(source_hub, section, note_link)
                            updated.append(str(source_hub))
            if vr and destination.startswith("02 Knowledge/"):
                written = Path(created[0])
                if written.exists():
                    append_link_to_managed_section(
                        written,
                        "Seen in Projects",
                        f"- [[{project.title}]] — connected through project Knowledge Weaving.",
                    )
                    updated.append(str(written))
        except Exception:
            pass

    update_plan_status(request.plan_id, "applied", created_files=created)

    return ApplyWeaveResponse(
        plan_id=request.plan_id,
        apply_mode=request.apply_mode,
        created_files=created,
        updated_files=updated,
        created_seed_notes=created_seed_notes,
        warnings=validation.warnings,
    )


def get_plan(plan_id_value: str) -> dict[str, Any] | None:
    return load_plan(plan_id_value)


def get_queue() -> list[dict[str, Any]]:
    from engine.knowledge_weaving.obsidian_writer import _read_queue

    return _read_queue()
