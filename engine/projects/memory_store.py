"""Structured project memory and proposal storage."""

from __future__ import annotations

import json
import re
import uuid
from pathlib import Path
from typing import Any

from engine.projects import store
from engine.projects.models import (
    ProjectMemoryObject,
    ProjectMemoryProposal,
    ProjectMemoryProposalItem,
    ProjectMemoryProposalStatus,
    ProjectMemorySource,
    ProjectMemoryStatus,
)


def project_runtime_dir(project_id: str) -> Path:
    return store.PROJECTS_DIR / project_id


def memory_path(project_id: str) -> Path:
    return project_runtime_dir(project_id) / "memory_objects.json"


def proposals_path(project_id: str) -> Path:
    return project_runtime_dir(project_id) / "memory_proposals.json"


def _read_json(path: Path, key: str) -> dict[str, Any]:
    if not path.exists():
        return {key: []}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get(key), list):
            return data
    except (json.JSONDecodeError, UnicodeDecodeError):
        pass
    return {key: []}


def _write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def _id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:10]}"


def list_memory(project_id: str, include_archived: bool = False) -> list[ProjectMemoryObject]:
    data = _read_json(memory_path(project_id), "memory")
    items = [ProjectMemoryObject.model_validate(item) for item in data.get("memory", [])]
    if include_archived:
        return sorted(items, key=lambda item: item.updated_at, reverse=True)
    return sorted(
        [item for item in items if item.status != "archived"],
        key=lambda item: item.updated_at,
        reverse=True,
    )


def save_memory_object(memory: ProjectMemoryObject) -> ProjectMemoryObject:
    data = _read_json(memory_path(memory.project_id), "memory")
    items = data.get("memory", [])
    payload = memory.model_dump()
    replaced = False
    for index, item in enumerate(items):
        if item.get("memory_id") == memory.memory_id:
            items[index] = payload
            replaced = True
            break
    if not replaced:
        items.append(payload)
    data["memory"] = items
    _write_json(memory_path(memory.project_id), data)
    return memory


def create_memory_object(
    project_id: str,
    item: ProjectMemoryProposalItem,
    *,
    source: ProjectMemorySource = "manual",
    conversation_id: str | None = None,
) -> ProjectMemoryObject:
    now = store.utc_now_iso()
    memory = ProjectMemoryObject(
        memory_id=_id("mem"),
        project_id=project_id,
        type=item.type,
        content=item.content.strip(),
        status="active" if item.status == "tentative" else item.status,
        confidence=item.confidence,
        source=source,
        source_refs=item.source_refs,
        conversation_id=conversation_id,
        created_at=now,
        updated_at=now,
    )
    return save_memory_object(memory)


def update_memory_object(
    project_id: str,
    memory_id: str,
    *,
    content: str | None = None,
    status: ProjectMemoryStatus | None = None,
    confidence: str | None = None,
) -> ProjectMemoryObject | None:
    items = list_memory(project_id, include_archived=True)
    for item in items:
        if item.memory_id == memory_id:
            data = item.model_dump()
            if content is not None:
                data["content"] = content.strip()
            if status is not None:
                data["status"] = status
            if confidence is not None:
                data["confidence"] = confidence
            data["updated_at"] = store.utc_now_iso()
            return save_memory_object(ProjectMemoryObject.model_validate(data))
    return None


def list_proposals(project_id: str, include_resolved: bool = True) -> list[ProjectMemoryProposal]:
    data = _read_json(proposals_path(project_id), "proposals")
    proposals = [ProjectMemoryProposal.model_validate(item) for item in data.get("proposals", [])]
    if not include_resolved:
        proposals = [item for item in proposals if item.status == "pending"]
    return sorted(proposals, key=lambda item: item.updated_at, reverse=True)


def save_proposal(proposal: ProjectMemoryProposal) -> ProjectMemoryProposal:
    data = _read_json(proposals_path(proposal.project_id), "proposals")
    items = data.get("proposals", [])
    payload = proposal.model_dump()
    replaced = False
    for index, item in enumerate(items):
        if item.get("proposal_id") == proposal.proposal_id:
            items[index] = payload
            replaced = True
            break
    if not replaced:
        items.append(payload)
    data["proposals"] = items
    _write_json(proposals_path(proposal.project_id), data)
    return proposal


def create_proposal(
    project_id: str,
    items: list[ProjectMemoryProposalItem],
    *,
    created_from: str = "manual",
    conversation_id: str | None = None,
    generation_method: str = "heuristic",
    summary: str = "",
) -> ProjectMemoryProposal:
    now = store.utc_now_iso()
    proposal = ProjectMemoryProposal(
        proposal_id=_id("memprop"),
        project_id=project_id,
        conversation_id=conversation_id,
        created_from=created_from,
        items=[item for item in items if item.content.strip()],
        status="pending",
        generation_method=generation_method,
        summary=summary,
        created_at=now,
        updated_at=now,
    )
    return save_proposal(proposal)


def update_proposal(
    project_id: str,
    proposal_id: str,
    *,
    items: list[ProjectMemoryProposalItem] | None = None,
    status: ProjectMemoryProposalStatus | None = None,
) -> ProjectMemoryProposal | None:
    proposals = list_proposals(project_id, include_resolved=True)
    for proposal in proposals:
        if proposal.proposal_id == proposal_id:
            data = proposal.model_dump()
            if items is not None:
                data["items"] = [item.model_dump() for item in items if item.content.strip()]
            if status is not None:
                data["status"] = status
            data["updated_at"] = store.utc_now_iso()
            return save_proposal(ProjectMemoryProposal.model_validate(data))
    return None


def accept_proposal(project_id: str, proposal_id: str) -> tuple[ProjectMemoryProposal | None, list[ProjectMemoryObject]]:
    proposal = next((item for item in list_proposals(project_id) if item.proposal_id == proposal_id), None)
    if not proposal:
        return None, []
    created = [
        create_memory_object(
            project_id,
            item,
            source="conversation" if proposal.created_from == "conversation" else "manual",
            conversation_id=proposal.conversation_id,
        )
        for item in proposal.items
    ]
    updated = update_proposal(project_id, proposal_id, status="accepted")
    return updated, created


def reject_proposal(project_id: str, proposal_id: str) -> ProjectMemoryProposal | None:
    return update_proposal(project_id, proposal_id, status="rejected")


def _sentence_candidates(text: str) -> list[str]:
    text = re.sub(r"\s+", " ", text).strip()
    parts = re.split(r"(?<=[.!?])\s+", text)
    return [part.strip() for part in parts if 24 <= len(part.strip()) <= 260]


def proposals_from_conversation(project_id: str, conversation: dict[str, Any]) -> ProjectMemoryProposal:
    messages = conversation.get("messages", [])[-8:]
    user_text = "\n".join(message.get("content", "") for message in messages if message.get("role") == "user")
    assistant_text = "\n".join(message.get("content", "") for message in messages if message.get("role") == "assistant")
    items: list[ProjectMemoryProposalItem] = []

    if re.search(r"\bremember\b|\bkeep in mind\b|\bfor this project\b", user_text, re.I):
        first = _sentence_candidates(user_text)[:1]
        if first:
            items.append(ProjectMemoryProposalItem(
                type="decision",
                content=first[0],
                confidence="high",
                reason="The user explicitly framed this as project-level guidance.",
            ))

    for sentence in _sentence_candidates(user_text + "\n" + assistant_text):
        lowered = sentence.lower()
        if "?" in sentence and len(items) < 8:
            items.append(ProjectMemoryProposalItem(
                type="open_question",
                content=sentence,
                confidence="medium",
                reason="This looks like an unresolved project question.",
            ))
        elif any(term in lowered for term in ("distinction", "difference between", "separate ", "not the same")) and len(items) < 8:
            items.append(ProjectMemoryProposalItem(
                type="distinction",
                content=sentence,
                confidence="medium",
                reason="This captures a distinction that may guide later project work.",
            ))
        elif any(term in lowered for term in ("shows that", "suggests that", "argues that", "the key pattern", "central claim")) and len(items) < 8:
            items.append(ProjectMemoryProposalItem(
                type="claim",
                content=sentence,
                confidence="medium",
                reason="This appears to be a project-level claim or pattern.",
            ))

    if not items and assistant_text.strip():
        for sentence in _sentence_candidates(assistant_text)[:2]:
            items.append(ProjectMemoryProposalItem(
                type="current_understanding",
                content=sentence,
                confidence="low",
                reason="Fallback project understanding extracted from the latest answer.",
            ))

    # Dedupe while preserving order.
    seen: set[str] = set()
    deduped: list[ProjectMemoryProposalItem] = []
    for item in items:
        key = item.content.lower()
        if key in seen:
            continue
        seen.add(key)
        deduped.append(item)
    return create_proposal(
        project_id,
        deduped[:8],
        created_from="conversation",
        conversation_id=conversation.get("id"),
        generation_method="heuristic",
    )


async def proposals_from_conversation_refined(project_id: str, conversation: dict[str, Any]) -> ProjectMemoryProposal:
    from engine.knowledge_weaving import deepseek_client
    from engine.projects import store

    project = store.get_project(project_id)
    if not project or not deepseek_client.is_configured():
        return proposals_from_conversation(project_id, conversation)

    recent = conversation.get("messages", [])[-8:]
    prompt = {
        "project": {
            "title": project.title,
            "purpose": project.purpose_raw,
            "active_question": project.active_question,
            "instructions_excerpt": project.instructions[:2000],
        },
        "recent_conversation": [
            {"role": item.get("role"), "content": str(item.get("content") or "")[:3000]}
            for item in recent
        ],
        "allowed_memory_types": [
            "project_brief", "current_understanding", "distinction", "claim",
            "open_question", "decision", "source_role", "term_to_track",
            "concept_to_track", "output_goal", "user_preference", "caution", "todo",
        ],
        "rules": [
            "Do not create memory from casual small talk.",
            "Prefer distinctions, decisions, open questions, claims, cautions, source roles.",
            "Mark assistant inferences tentative.",
            "Return JSON only.",
        ],
    }
    try:
        data = await deepseek_client.generate_json(
            "You create proposed project memory updates for Zayn. Return JSON only.",
            json.dumps(prompt, ensure_ascii=False),
        )
        items = [
            ProjectMemoryProposalItem.model_validate(item)
            for item in data.get("items", [])
            if isinstance(item, dict) and str(item.get("content") or "").strip()
        ]
        if not items:
            return proposals_from_conversation(project_id, conversation)
        return create_proposal(
            project_id,
            items[:10],
            created_from="conversation",
            conversation_id=conversation.get("id"),
            generation_method="llm_refined",
            summary=str(data.get("summary") or "LLM-refined memory proposal."),
        )
    except Exception:
        return proposals_from_conversation(project_id, conversation)
