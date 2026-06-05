from __future__ import annotations

from fastapi import APIRouter, Body, HTTPException
from pydantic import BaseModel

from engine.projects import chat_service, context_pack, instruction_generator, map_service, memory_store, research_service, service, store, tools
from engine.projects.context_engine import build_project_context_bundle
from engine.projects.models import (
    CreateProjectMemoryProposalRequest,
    CreateProjectRequest,
    GenerateProjectInstructionsRequest,
    LinkProjectSourceRequest,
    ProjectActiveQuestionRequest,
    ProjectContextPackResponse,
    ProjectInstructionsPreview,
    ProjectListResponse,
    ProjectMapApplyRequest,
    ProjectMapApplyResponse,
    ProjectMapPreviewRequest,
    ProjectMapPreviewResponse,
    ProjectMemoryProposalsResponse,
    ProjectMemoryResponse,
    ProjectResponse,
    SaveProjectInstructionsRequest,
    ProjectSynthesisApplyRequest,
    ProjectSynthesisApplyResponse,
    ProjectSynthesisPreviewResponse,
    ProjectSourceRoleRequest,
    ProjectToolRequest,
    ProjectToolResponse,
    UpdateProjectMemoryObjectRequest,
    UpdateProjectMemoryProposalRequest,
    UpdateProjectRequest,
)
from engine.projects.obsidian_project_writer import ensure_project_workspace, sync_working_memory
from engine.storage import conversation_store
from engine.assistant.providers import AssistantConfigurationError, AssistantGenerationError


router = APIRouter(prefix="/projects", tags=["projects"])


class ProjectConversationCreateRequest(BaseModel):
    title: str | None = None
    active_document_id: str | None = None


class ProjectConversationPatchRequest(BaseModel):
    title: str | None = None


class ProjectAskRequest(BaseModel):
    question: str | None = None
    mode: str = "ask"
    conversation_id: str | None = None
    active_document_id: str | None = None
    selected_context: dict | None = None


def _assistant_http_error(exc: Exception, status_code: int) -> HTTPException:
    detail = getattr(exc, "detail", None)
    return HTTPException(
        status_code=status_code,
        detail=detail if isinstance(detail, dict) else str(exc),
    )


@router.get("")
def list_projects(include_archived: bool = False) -> ProjectListResponse:
    return ProjectListResponse(status="ok", projects=store.list_projects(include_archived))


@router.post("")
def create_project(payload: CreateProjectRequest) -> ProjectResponse:
    project = service.create_project(payload.title, payload.description)
    return ProjectResponse(status="ok", project=project)


@router.post("/intake")
def refresh_all_intake() -> ProjectListResponse:
    projects = []
    for project in store.list_projects():
        refreshed = project
        for document_id in project.source_ids:
            linked = service.link_document(project.project_id, document_id)
            if linked:
                refreshed = linked
        ensure_project_workspace(refreshed)
        projects.append(refreshed)
    return ProjectListResponse(status="ok", projects=projects)


@router.get("/{project_id}")
def get_project(project_id: str) -> ProjectResponse:
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    return ProjectResponse(status="ok", project=project)


@router.patch("/{project_id}")
def update_project(project_id: str, payload: UpdateProjectRequest) -> ProjectResponse:
    project = service.update_project(project_id, **payload.model_dump(exclude_unset=True))
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    return ProjectResponse(status="ok", project=project)


@router.delete("/{project_id}")
def archive_project(project_id: str) -> ProjectResponse:
    project = service.update_project(project_id, status="archived")
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    return ProjectResponse(status="ok", project=project)


@router.patch("/{project_id}/archive")
def archive_project_patch(project_id: str) -> ProjectResponse:
    return archive_project(project_id)


@router.post("/{project_id}/sources")
def link_source(project_id: str, payload: LinkProjectSourceRequest) -> ProjectResponse:
    project = service.link_document(project_id, payload.document_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project or document not found.")
    return ProjectResponse(status="ok", project=project)


@router.delete("/{project_id}/sources/{document_id}")
def unlink_source(project_id: str, document_id: str) -> ProjectResponse:
    project = service.unlink_document(project_id, document_id)
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    return ProjectResponse(status="ok", project=project)


@router.patch("/{project_id}/sources/{document_id}/role")
def update_source_role(
    project_id: str,
    document_id: str,
    payload: ProjectSourceRoleRequest,
) -> ProjectResponse:
    project = service.update_source_role(project_id, document_id, payload.source_role)
    if not project:
        raise HTTPException(status_code=404, detail="Project or source not found.")
    return ProjectResponse(status="ok", project=project)


@router.patch("/{project_id}/active-question")
def update_active_question(project_id: str, payload: ProjectActiveQuestionRequest) -> ProjectResponse:
    project = service.update_active_question(project_id, payload.active_question)
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    return ProjectResponse(status="ok", project=project)


@router.post("/{project_id}/intake")
def refresh_intake(project_id: str) -> ProjectResponse:
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    refreshed = project
    for document_id in project.source_ids:
        linked = service.link_document(project_id, document_id)
        if linked:
            refreshed = linked
    ensure_project_workspace(refreshed)
    return ProjectResponse(status="ok", project=refreshed)


@router.post("/{project_id}/instructions/generate")
async def generate_instructions(
    project_id: str,
    payload: GenerateProjectInstructionsRequest,
) -> ProjectInstructionsPreview:
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    instructions, generated, provider, warning = await instruction_generator.generate_instructions(
        project,
        payload.purpose_raw,
    )
    return ProjectInstructionsPreview(
        status="ok",
        project_id=project_id,
        instructions=instructions,
        generated=generated,
        provider=provider,
        warning=warning,
    )


@router.post("/{project_id}/instructions/save")
def save_instructions(project_id: str, payload: SaveProjectInstructionsRequest) -> ProjectResponse:
    project = service.save_instructions(
        project_id,
        instructions=payload.instructions,
        purpose_raw=payload.purpose_raw,
        mode=payload.mode,
    )
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    return ProjectResponse(status="ok", project=project)


@router.put("/{project_id}/instructions")
def put_instructions(project_id: str, payload: SaveProjectInstructionsRequest) -> ProjectResponse:
    return save_instructions(project_id, payload)


@router.post("/{project_id}/finalize")
def finalize_project(project_id: str) -> dict:
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    paths = ensure_project_workspace(project)
    return {"status": "ok", "project": project, "paths": paths}


@router.get("/{project_id}/sources")
def project_sources(project_id: str) -> dict:
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    return {
        "status": "ok",
        "project_id": project_id,
        "sources": project.source_summaries,
    }


@router.get("/{project_id}/memory")
def list_project_memory(project_id: str) -> ProjectMemoryResponse:
    if not store.get_project(project_id):
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    return ProjectMemoryResponse(status="ok", project_id=project_id, memory=memory_store.list_memory(project_id))


@router.patch("/{project_id}/memory/{memory_id}")
def update_project_memory(
    project_id: str,
    memory_id: str,
    payload: UpdateProjectMemoryObjectRequest,
) -> dict:
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    updated = memory_store.update_memory_object(
        project_id,
        memory_id,
        content=payload.content,
        status=payload.status,
        confidence=payload.confidence,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Memory object not found.")
    sync_working_memory(project, memory_store.list_memory(project_id))
    return {"status": "ok", "memory": updated}


@router.get("/{project_id}/memory/proposals")
def list_project_memory_proposals(project_id: str) -> ProjectMemoryProposalsResponse:
    if not store.get_project(project_id):
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    return ProjectMemoryProposalsResponse(
        status="ok",
        project_id=project_id,
        proposals=memory_store.list_proposals(project_id),
    )


@router.post("/{project_id}/memory/proposals")
def create_project_memory_proposal(
    project_id: str,
    payload: CreateProjectMemoryProposalRequest,
) -> dict:
    if not store.get_project(project_id):
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    proposal = memory_store.create_proposal(
        project_id,
        payload.items,
        created_from=payload.created_from,
        conversation_id=payload.conversation_id,
    )
    return {"status": "ok", "proposal": proposal}


@router.post("/{project_id}/memory/proposals/from-conversation")
async def propose_project_memory_from_conversation(
    project_id: str,
    conversation_id: str,
) -> dict:
    if not store.get_project(project_id):
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    conversation = conversation_store.get_project_conversation(project_id, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    proposal = await memory_store.proposals_from_conversation_refined(project_id, conversation)
    return {"status": "ok", "proposal": proposal}


@router.patch("/{project_id}/memory/proposals/{proposal_id}")
def update_project_memory_proposal(
    project_id: str,
    proposal_id: str,
    payload: UpdateProjectMemoryProposalRequest,
) -> dict:
    if not store.get_project(project_id):
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    proposal = memory_store.update_proposal(
        project_id,
        proposal_id,
        items=payload.items,
        status=payload.status,
    )
    if not proposal:
        raise HTTPException(status_code=404, detail="Memory proposal not found.")
    return {"status": "ok", "proposal": proposal}


@router.post("/{project_id}/memory/proposals/{proposal_id}/accept")
def accept_project_memory_proposal(project_id: str, proposal_id: str) -> dict:
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    proposal, created = memory_store.accept_proposal(project_id, proposal_id)
    if not proposal:
        raise HTTPException(status_code=404, detail="Memory proposal not found.")
    working_memory_path = sync_working_memory(project, memory_store.list_memory(project_id))
    return {"status": "ok", "proposal": proposal, "created_memory": created, "working_memory_path": working_memory_path}


@router.post("/{project_id}/memory/proposals/{proposal_id}/reject")
def reject_project_memory_proposal(project_id: str, proposal_id: str) -> dict:
    if not store.get_project(project_id):
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    proposal = memory_store.reject_proposal(project_id, proposal_id)
    if not proposal:
        raise HTTPException(status_code=404, detail="Memory proposal not found.")
    return {"status": "ok", "proposal": proposal}


@router.post("/{project_id}/map/preview")
def preview_project_map(project_id: str, payload: ProjectMapPreviewRequest | None = None) -> ProjectMapPreviewResponse:
    try:
        markdown, warnings = map_service.preview_project_map(project_id, focus=(payload.focus if payload else ""))
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ProjectMapPreviewResponse(status="ok", project_id=project_id, markdown=markdown, warnings=warnings)


@router.post("/{project_id}/map/apply")
def apply_project_map(project_id: str, payload: ProjectMapApplyRequest) -> ProjectMapApplyResponse:
    try:
        path = map_service.apply_project_map_markdown(project_id, payload.markdown)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    project = store.get_project(project_id)
    return ProjectMapApplyResponse(
        status="ok",
        project_id=project_id,
        project_map_path=project.project_map_path if project else "",
        absolute_path=path,
    )


@router.post("/{project_id}/tools/summarize-state")
def summarize_project_state(project_id: str, payload: ProjectToolRequest | None = None) -> ProjectToolResponse:
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    bundle = build_project_context_bundle(
        project_id=project_id,
        user_message=(payload.term if payload and payload.term else "summarize project state"),
    )
    lines = [
        f"# Project State - {project.title}",
        "",
        f"Active question: {project.active_question or 'Not set yet.'}",
        "",
        "## Sources",
        *(f"- {source.title} ({source.source_role})" for source in project.source_summaries),
        "",
        "## Memory",
    ]
    if bundle.accepted_memory:
        lines.extend(f"- [{item.type}] {item.content}" for item in bundle.accepted_memory[:20])
    else:
        lines.append("No accepted project memory yet.")
    lines.extend(["", "## Context Trace", f"- Used {len(bundle.source_summaries)} sources, {len(bundle.project_notes)} project notes, {len(bundle.knowledge_notes)} knowledge notes."])
    return ProjectToolResponse(
        status="ok",
        project_id=project_id,
        title="Project State",
        markdown="\n".join(lines),
        trace=bundle.trace,
        research=research_service.summarize_project(project_id, payload.question if payload else ""),
    )


@router.post("/{project_id}/tools/trace-term")
def trace_project_term(project_id: str, payload: ProjectToolRequest) -> ProjectToolResponse:
    term = payload.term.strip()
    if not term:
        raise HTTPException(status_code=400, detail="A term is required.")
    try:
        bundle = build_project_context_bundle(project_id=project_id, user_message=term)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    lines = [f"# Trace Term - {term}", "", "## Project Sources"]
    for source in bundle.source_summaries:
        matched_terms = [item for item in source.key_terms if term.lower() in item.lower() or item.lower() in term.lower()]
        line = f"- {source.title} ({source.source_role})"
        if matched_terms:
            line += f" — intake terms: {', '.join(matched_terms)}"
        lines.append(line)
    lines.extend(["", "## Matching Source Segments"])
    if bundle.source_segments:
        for item in bundle.source_segments[:8]:
            lines.extend([f"### {item.title}", item.excerpt, ""])
    else:
        lines.append("No parsed project source segments matched this term yet.")
    lines.extend(["", "## Universal Knowledge Notes"])
    if bundle.knowledge_notes:
        for item in bundle.knowledge_notes[:8]:
            lines.extend([f"- {item.title} ({item.path})", f"  - {item.excerpt[:220]}"])
    else:
        lines.append("No matching 02 Knowledge notes were found.")
    return ProjectToolResponse(
        status="ok",
        project_id=project_id,
        title=f"Trace Term - {term}",
        markdown="\n".join(lines),
        trace=bundle.trace,
        research=research_service.trace_term(project_id, term),
    )


@router.post("/{project_id}/tools/relevant-sources")
def find_relevant_project_sources(project_id: str, payload: ProjectToolRequest) -> ProjectToolResponse:
    try:
        return tools.find_relevant_sources(project_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/{project_id}/context-preview")
def project_context_preview(
    project_id: str,
    q: str = "",
    active_document_id: str | None = None,
) -> dict:
    try:
        bundle = build_project_context_bundle(
            project_id=project_id,
            user_message=q or "What is this project about?",
            active_document_id=active_document_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {
        "status": "ok",
        "project_id": project_id,
        "trace": bundle.trace,
        "sources": bundle.source_summaries,
        "project_notes": [item.__dict__ for item in bundle.project_notes],
        "source_segments": [item.__dict__ for item in bundle.source_segments],
        "knowledge_notes": [item.__dict__ for item in bundle.knowledge_notes],
    }


@router.get("/{project_id}/conversations")
def list_project_conversations(project_id: str) -> dict:
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    return {
        "project_id": project_id,
        "conversations": conversation_store.list_project_conversations(project_id),
    }


@router.post("/{project_id}/conversations")
def create_project_conversation(
    project_id: str,
    payload: ProjectConversationCreateRequest = Body(default=ProjectConversationCreateRequest()),
) -> dict:
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    if payload.active_document_id and payload.active_document_id not in project.source_ids:
        raise HTTPException(status_code=400, detail="Active document is not linked to this project.")
    conversation = conversation_store.create_project_conversation(
        project_id,
        title=payload.title,
        active_document_id=payload.active_document_id,
    )
    return {"status": "ok", "conversation": conversation}


@router.get("/{project_id}/conversations/{conversation_id}")
def get_project_conversation(project_id: str, conversation_id: str) -> dict:
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    conversation = conversation_store.get_project_conversation(project_id, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return conversation


@router.patch("/{project_id}/conversations/{conversation_id}")
def update_project_conversation(
    project_id: str,
    conversation_id: str,
    payload: ProjectConversationPatchRequest,
) -> dict:
    if not store.get_project(project_id):
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    if payload.title is None:
        raise HTTPException(status_code=400, detail="No conversation changes provided.")
    conversation = conversation_store.rename_project_conversation(project_id, conversation_id, payload.title)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"status": "ok", "conversation": conversation}


@router.delete("/{project_id}/conversations/{conversation_id}")
def delete_project_conversation(project_id: str, conversation_id: str) -> dict:
    if not store.get_project(project_id):
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    deleted = conversation_store.delete_project_conversation(project_id, conversation_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"status": "ok", "deleted": conversation_id}


@router.get("/{project_id}/conversations/{conversation_id}/messages")
def get_project_conversation_messages(project_id: str, conversation_id: str) -> dict:
    if not store.get_project(project_id):
        raise HTTPException(status_code=404, detail=f"Project not found: {project_id}")
    conversation = conversation_store.get_project_conversation(project_id, conversation_id)
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {
        "project_id": project_id,
        "conversation": conversation,
        "messages": conversation.get("messages", []),
    }


@router.post("/{project_id}/conversations/{conversation_id}/messages")
async def post_project_conversation_message(
    project_id: str,
    conversation_id: str,
    payload: ProjectAskRequest,
) -> dict:
    payload.conversation_id = conversation_id
    try:
        return await chat_service.ask_project(
            project_id=project_id,
            question=payload.question or "",
            conversation_id=payload.conversation_id,
            mode=payload.mode,
            active_document_id=payload.active_document_id,
            selected_context=payload.selected_context,
        )
    except AssistantConfigurationError as exc:
        raise _assistant_http_error(exc, 400) from exc
    except AssistantGenerationError as exc:
        raise _assistant_http_error(exc, 503) from exc
    except chat_service.ProjectChatError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{project_id}/ask")
async def ask_project(project_id: str, payload: ProjectAskRequest) -> dict:
    try:
        return await chat_service.ask_project(
            project_id=project_id,
            question=payload.question or "",
            conversation_id=payload.conversation_id,
            mode=payload.mode,
            active_document_id=payload.active_document_id,
            selected_context=payload.selected_context,
        )
    except AssistantConfigurationError as exc:
        raise _assistant_http_error(exc, 400) from exc
    except AssistantGenerationError as exc:
        raise _assistant_http_error(exc, 503) from exc
    except chat_service.ProjectChatError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{project_id}/tools/compare-sources")
def compare_project_sources(project_id: str, payload: ProjectToolRequest) -> ProjectToolResponse:
    try:
        return tools.compare_sources(project_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{project_id}/tools/find-tensions")
def find_project_tensions(project_id: str, payload: ProjectToolRequest) -> ProjectToolResponse:
    try:
        return tools.find_tensions(project_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{project_id}/tools/create-synthesis-preview")
def create_project_synthesis_preview(
    project_id: str,
    payload: ProjectToolRequest,
) -> ProjectSynthesisPreviewResponse:
    try:
        return tools.preview_synthesis(project_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{project_id}/tools/create-synthesis-apply")
def create_project_synthesis_apply(
    project_id: str,
    payload: ProjectSynthesisApplyRequest,
) -> ProjectSynthesisApplyResponse:
    try:
        result = tools.apply_synthesis(project_id, payload)
        try:
            context_pack.build_context_pack(project_id)
        except Exception:
            pass
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{project_id}/context-pack")
def get_project_context_pack(project_id: str) -> ProjectContextPackResponse:
    try:
        pack, state = context_pack.context_pack_state(project_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ProjectContextPackResponse(status="ok", project_id=project_id, context_pack=pack, state=state)


@router.post("/{project_id}/context-pack/rebuild")
def rebuild_project_context_pack(project_id: str) -> ProjectContextPackResponse:
    try:
        pack = context_pack.build_context_pack(project_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return ProjectContextPackResponse(status="ok", project_id=project_id, context_pack=pack, state="current")
