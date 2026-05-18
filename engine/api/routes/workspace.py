"""Workspace API routes.

  GET /documents/{document_id}/progress
  POST /documents/{document_id}/progress
  GET /documents/{document_id}/notes
  POST /documents/{document_id}/notes
  PATCH /documents/{document_id}/notes/{note_id}
  DELETE /documents/{document_id}/notes/{note_id}
  GET /documents/{document_id}/highlights
  POST /documents/{document_id}/highlights
  DELETE /documents/{document_id}/highlights/{highlight_id}
  GET /documents/{document_id}/artifacts
  POST /documents/{document_id}/artifacts/generate
  GET /documents/{document_id}/artifacts/{artifact_id}/markdown
  POST /documents/{document_id}/artifacts/{artifact_id}/export-markdown
  DELETE /documents/{document_id}/artifacts/{artifact_id}
"""

from fastapi import APIRouter, HTTPException, Body
from pydantic import BaseModel
from typing import Optional

from engine.db import repository
from engine.storage import artifact_store, document_store, learning_trace_store, obsidian_workspace
from engine.assistant import learning_profiles, memory
from engine.assistant.providers import get_assistant_status, generate_chat_response, AssistantConfigurationError, AssistantGenerationError
from engine.assistant.context_builder import build_context
from engine.assistant.prompts import build_artifact_system_prompt, build_artifact_user_prompt

router = APIRouter(prefix="/documents", tags=["workspace"])


def _assistant_http_error(exc: Exception, status_code: int) -> HTTPException:
    detail = getattr(exc, "detail", None)
    return HTTPException(
        status_code=status_code,
        detail=detail if isinstance(detail, dict) else str(exc),
    )

# --- Progress ---

class ProgressRequest(BaseModel):
    active_segment_id: Optional[str] = None
    current_segment_index: int = 0
    playback_rate: float = 1.0

@router.get("/{document_id}/progress")
def get_progress(document_id: str) -> dict:
    if not document_store.get_manifest_entry(document_id):
        raise HTTPException(status_code=404, detail="Document not found.")
    
    prog = repository.get_reading_progress(document_id)
    if prog:
        return prog
    # Default progress
    return {
        "document_id": document_id,
        "active_segment_id": None,
        "current_segment_index": 0,
        "playback_rate": 1.0,
        "updated_at": None
    }

@router.post("/{document_id}/progress")
def save_progress(document_id: str, payload: ProgressRequest) -> dict:
    if not document_store.get_manifest_entry(document_id):
        raise HTTPException(status_code=404, detail="Document not found.")
    
    return repository.save_reading_progress(
        document_id, 
        payload.active_segment_id, 
        payload.current_segment_index, 
        payload.playback_rate
    )

# --- Notes ---

class NoteCreateRequest(BaseModel):
    segment_id: Optional[str] = None
    content: str

class NoteUpdateRequest(BaseModel):
    content: str

@router.get("/{document_id}/notes")
def get_notes(document_id: str) -> list[dict]:
    if not document_store.get_manifest_entry(document_id):
        raise HTTPException(status_code=404, detail="Document not found.")
    return repository.get_notes(document_id)

@router.post("/{document_id}/notes")
def create_note(document_id: str, payload: NoteCreateRequest) -> dict:
    if not document_store.get_manifest_entry(document_id):
        raise HTTPException(status_code=404, detail="Document not found.")
    return repository.create_note(document_id, payload.content, payload.segment_id)

@router.patch("/{document_id}/notes/{note_id}")
def update_note(document_id: str, note_id: str, payload: NoteUpdateRequest) -> dict:
    updated = repository.update_note(note_id, payload.content)
    if not updated:
        raise HTTPException(status_code=404, detail="Note not found.")
    return updated

@router.delete("/{document_id}/notes/{note_id}")
def delete_note(document_id: str, note_id: str) -> dict:
    deleted = repository.delete_note(note_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Note not found.")
    return {"status": "ok", "deleted": note_id}

# --- Highlights ---

class HighlightCreateRequest(BaseModel):
    segment_id: str
    color: str = "gold"
    note: Optional[str] = None

@router.get("/{document_id}/highlights")
def get_highlights(document_id: str) -> list[dict]:
    if not document_store.get_manifest_entry(document_id):
        raise HTTPException(status_code=404, detail="Document not found.")
    return repository.get_highlights(document_id)

@router.post("/{document_id}/highlights")
def create_highlight(document_id: str, payload: HighlightCreateRequest) -> dict:
    if not document_store.get_manifest_entry(document_id):
        raise HTTPException(status_code=404, detail="Document not found.")
    return repository.create_highlight(document_id, payload.segment_id, payload.color, payload.note)

@router.delete("/{document_id}/highlights/{highlight_id}")
def delete_highlight(document_id: str, highlight_id: str) -> dict:
    deleted = repository.delete_highlight(highlight_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Highlight not found.")
    return {"status": "ok", "deleted": highlight_id}

# --- Study Artifacts ---

class GenerateArtifactRequest(BaseModel):
    artifact_type: str  # study_guide | summary | review_questions | flashcards | key_terms | checklist
    source_mode: str    # whole_document | selected_segment | search_query | current_context
    active_segment_id: Optional[str] = None
    query: Optional[str] = None
    title: Optional[str] = None

class ArtifactCreateRequest(BaseModel):
    conversation_id: Optional[str] = None
    type: str = "other"
    title: Optional[str] = None
    content_markdown: str
    source_message_ids: list[str] = []
    metadata: dict = {}

class ArtifactPatchRequest(BaseModel):
    title: Optional[str] = None
    content_markdown: Optional[str] = None
    metadata: Optional[dict] = None

class ExportArtifactRequest(BaseModel):
    write_to_file: bool = False

class WeakPointCreateRequest(BaseModel):
    title: str
    description: str = ""
    status: str = "open"
    source_conversation_id: Optional[str] = None
    source_message_ids: list[str] = []
    source_segment_ids: list[str] = []
    learning_profile: Optional[str] = None
    mastery: str = "new"
    tags: list[str] = []

class WeakPointPatchRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    mastery: Optional[str] = None
    tags: Optional[list[str]] = None
    last_reviewed_at: Optional[str] = None

class DrillItemCreateRequest(BaseModel):
    weak_point_id: Optional[str] = None
    question: str
    expected_answer: str = ""
    status: str = "queued"

class DrillItemPatchRequest(BaseModel):
    question: Optional[str] = None
    expected_answer: Optional[str] = None
    status: Optional[str] = None
    last_answer: Optional[str] = None
    last_feedback: Optional[str] = None

def _document_or_404(document_id: str) -> dict:
    entry = document_store.get_manifest_entry(document_id)
    if entry is not None:
        return entry
    repo_doc = repository.get_document(document_id)
    if repo_doc:
        return repo_doc
    raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")

def _mirror_artifact_if_enabled(document: dict, artifact: dict) -> dict:
    out_path = obsidian_workspace.mirror_artifact(document, artifact)
    if out_path:
        updated = artifact_store.update_artifact(
            artifact["document_id"],
            artifact["id"],
            obsidian_path=out_path,
        )
        return updated or artifact
    return artifact

def _mirror_trace_if_enabled(document: dict, trace: dict) -> None:
    obsidian_workspace.mirror_learning_trace(document, trace)
    workspace = memory.build_workspace_memory(trace["document_id"])
    obsidian_workspace.mirror_workspace_memory(document, workspace)

@router.get("/{document_id}/learning-traces")
def get_learning_traces(document_id: str) -> dict:
    _document_or_404(document_id)
    return learning_trace_store.get_trace(document_id)

@router.post("/{document_id}/weak-points")
def create_weak_point(document_id: str, payload: WeakPointCreateRequest) -> dict:
    document = _document_or_404(document_id)
    item = learning_trace_store.create_weak_point(
        document_id,
        title=payload.title,
        description=payload.description,
        status=payload.status,
        source_conversation_id=payload.source_conversation_id,
        source_message_ids=payload.source_message_ids,
        source_segment_ids=payload.source_segment_ids,
        learning_profile=payload.learning_profile or learning_profiles.get_document_profile_id(document_id),
        mastery=payload.mastery,
        tags=payload.tags,
    )
    trace = learning_trace_store.get_trace(document_id)
    _mirror_trace_if_enabled(document, trace)
    return {"status": "ok", "weak_point": item, "trace": trace}

@router.patch("/{document_id}/weak-points/{weak_point_id}")
def update_weak_point(document_id: str, weak_point_id: str, payload: WeakPointPatchRequest) -> dict:
    document = _document_or_404(document_id)
    item = learning_trace_store.update_weak_point(
        document_id,
        weak_point_id,
        payload.model_dump(exclude_none=True),
    )
    if not item:
        raise HTTPException(status_code=404, detail="Weak point not found.")
    trace = learning_trace_store.get_trace(document_id)
    _mirror_trace_if_enabled(document, trace)
    return {"status": "ok", "weak_point": item, "trace": trace}

@router.delete("/{document_id}/weak-points/{weak_point_id}")
def delete_weak_point(document_id: str, weak_point_id: str) -> dict:
    document = _document_or_404(document_id)
    deleted = learning_trace_store.delete_weak_point(document_id, weak_point_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Weak point not found.")
    trace = learning_trace_store.get_trace(document_id)
    _mirror_trace_if_enabled(document, trace)
    return {"status": "ok", "trace": trace}

@router.post("/{document_id}/drill-items")
def create_drill_item(document_id: str, payload: DrillItemCreateRequest) -> dict:
    document = _document_or_404(document_id)
    item = learning_trace_store.create_drill_item(
        document_id,
        weak_point_id=payload.weak_point_id,
        question=payload.question,
        expected_answer=payload.expected_answer,
        status=payload.status,
    )
    trace = learning_trace_store.get_trace(document_id)
    _mirror_trace_if_enabled(document, trace)
    return {"status": "ok", "drill_item": item, "trace": trace}

@router.patch("/{document_id}/drill-items/{drill_item_id}")
def update_drill_item(document_id: str, drill_item_id: str, payload: DrillItemPatchRequest) -> dict:
    document = _document_or_404(document_id)
    item = learning_trace_store.update_drill_item(
        document_id,
        drill_item_id,
        payload.model_dump(exclude_none=True),
    )
    if not item:
        raise HTTPException(status_code=404, detail="Drill item not found.")
    trace = learning_trace_store.get_trace(document_id)
    _mirror_trace_if_enabled(document, trace)
    return {"status": "ok", "drill_item": item, "trace": trace}

@router.delete("/{document_id}/drill-items/{drill_item_id}")
def delete_drill_item(document_id: str, drill_item_id: str) -> dict:
    document = _document_or_404(document_id)
    deleted = learning_trace_store.delete_drill_item(document_id, drill_item_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Drill item not found.")
    trace = learning_trace_store.get_trace(document_id)
    _mirror_trace_if_enabled(document, trace)
    return {"status": "ok", "trace": trace}

@router.post("/{document_id}/weak-points/{weak_point_id}/generate-drill")
def generate_drill_from_weak_point(document_id: str, weak_point_id: str) -> dict:
    document = _document_or_404(document_id)
    trace = learning_trace_store.get_trace(document_id)
    weak = next((item for item in trace["weak_points"] if item.get("id") == weak_point_id), None)
    if not weak:
        raise HTTPException(status_code=404, detail="Weak point not found.")
    question = f"In your own words, repair this weak point: {weak.get('title')}"
    expected = weak.get("description") or "Explain the distinction clearly and connect it to the document context."
    item = learning_trace_store.create_drill_item(
        document_id,
        weak_point_id=weak_point_id,
        question=question,
        expected_answer=expected,
    )
    trace = learning_trace_store.get_trace(document_id)
    _mirror_trace_if_enabled(document, trace)
    return {"status": "ok", "drill_item": item, "trace": trace}

@router.get("/{document_id}/artifacts")
def get_artifacts(
    document_id: str,
    type: Optional[str] = None,
    conversation_id: Optional[str] = None,
) -> list[dict]:
    _document_or_404(document_id)
    return artifact_store.list_artifacts(
        document_id,
        artifact_type=type,
        conversation_id=conversation_id,
    )

@router.post("/{document_id}/artifacts")
def create_artifact(document_id: str, payload: ArtifactCreateRequest) -> dict:
    document = _document_or_404(document_id)
    if not payload.content_markdown.strip():
        raise HTTPException(status_code=400, detail="content_markdown is required.")
    metadata = dict(payload.metadata or {})
    if "learning_profile" not in metadata:
        metadata["learning_profile"] = learning_profiles.get_document_profile_id(document_id)
    artifact = artifact_store.create_artifact(
        document_id=document_id,
        conversation_id=payload.conversation_id,
        artifact_type=payload.type,
        title=payload.title,
        content_markdown=payload.content_markdown,
        source_message_ids=payload.source_message_ids,
        metadata=metadata,
    )
    artifact = _mirror_artifact_if_enabled(document, artifact)
    return {"status": "ok", "artifact": artifact, "obsidian_path": artifact.get("obsidian_path")}

@router.get("/{document_id}/artifacts/{artifact_id}")
def get_artifact(document_id: str, artifact_id: str) -> dict:
    _document_or_404(document_id)
    artifact = artifact_store.get_artifact(document_id, artifact_id)
    if not artifact:
        raise HTTPException(status_code=404, detail="Artifact not found.")
    return artifact

@router.patch("/{document_id}/artifacts/{artifact_id}")
def update_artifact(document_id: str, artifact_id: str, payload: ArtifactPatchRequest) -> dict:
    document = _document_or_404(document_id)
    artifact = artifact_store.update_artifact(
        document_id,
        artifact_id,
        title=payload.title,
        content_markdown=payload.content_markdown,
        metadata=payload.metadata,
    )
    if not artifact:
        raise HTTPException(status_code=404, detail="Artifact not found.")
    artifact = _mirror_artifact_if_enabled(document, artifact)
    return {"status": "ok", "artifact": artifact, "obsidian_path": artifact.get("obsidian_path")}

@router.post("/{document_id}/artifacts/generate")
async def generate_artifact(document_id: str, payload: GenerateArtifactRequest) -> dict:
    valid_types = artifact_store.ARTIFACT_TYPES | set(artifact_store.LEGACY_TYPE_MAP)
    if payload.artifact_type not in valid_types:
        raise HTTPException(status_code=400, detail=f"Invalid artifact_type: {payload.artifact_type}")

    status = get_assistant_status()
    if not status["configured"]:
        raise HTTPException(status_code=400, detail=status["reason"])

    entry = _document_or_404(document_id)

    extracted_json_path = entry.get("extracted_json_path")
    if not extracted_json_path:
        raise HTTPException(status_code=400, detail="No extracted document context is available for artifact generation.")
    json_path = document_store.resolve_repo_path(extracted_json_path)
    if not json_path.exists():
        raise HTTPException(status_code=404, detail="Extracted JSON missing.")

    try:
        parsed = document_store.load_extracted_json(json_path)
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Failed to read the extracted document JSON.") from exc

    segments = [s for s in parsed.get("segments", []) if not s.get("is_skipped")]
    document_title = parsed.get("document", {}).get("title", entry.get("original_filename", "Document"))

    # Map source_mode to context_builder mode
    builder_mode = "ask"
    if payload.source_mode == "whole_document":
        builder_mode = "summarize"
    elif payload.source_mode == "selected_segment":
        builder_mode = "explain"
    
    # Force query to None if not using search_query mode
    effective_query = payload.query if payload.source_mode == "search_query" else None

    context_text, included_ids, retrieved_ids = build_context(
        segments=segments,
        document_id=document_id,
        active_segment_id=payload.active_segment_id,
        mode=builder_mode,
        question=effective_query
    )

    if not context_text:
        raise HTTPException(status_code=400, detail="No valid context found for this document.")

    system_prompt = build_artifact_system_prompt(payload.artifact_type)
    user_prompt = build_artifact_user_prompt(
        artifact_type=payload.artifact_type,
        document_title=document_title,
        context_text=context_text,
        query=effective_query
    )

    try:
        content = await generate_chat_response(system_prompt, user_prompt)
    except AssistantConfigurationError as exc:
        raise _assistant_http_error(exc, 400) from exc
    except AssistantGenerationError as exc:
        raise _assistant_http_error(exc, 503) from exc

    title = payload.title or payload.artifact_type.replace("_", " ").title()

    artifact = artifact_store.create_artifact(
        document_id=document_id,
        artifact_type=payload.artifact_type,
        content_markdown=content,
        title=title,
        metadata={
            "source_mode": payload.source_mode,
            "active_segment_id": payload.active_segment_id,
            "query": payload.query,
            "context_segment_ids": list(set(included_ids + retrieved_ids)),
            "provider": status["provider"],
            "model": status["model"],
            "learning_profile": learning_profiles.get_document_profile_id(document_id),
        },
    )
    artifact = _mirror_artifact_if_enabled(entry, artifact)
    return artifact

@router.delete("/{document_id}/artifacts/{artifact_id}")
def delete_artifact(document_id: str, artifact_id: str) -> dict:
    _document_or_404(document_id)
    deleted = artifact_store.delete_artifact(document_id, artifact_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Artifact not found.")
    return {"status": "ok"}

@router.get("/{document_id}/artifacts/{artifact_id}/markdown")
def get_artifact_markdown(document_id: str, artifact_id: str) -> dict:
    _document_or_404(document_id)
    artifact = artifact_store.get_artifact(document_id, artifact_id)
    if not artifact:
        raise HTTPException(status_code=404, detail="Artifact not found.")
    return {
        "status": "ok",
        "artifact_id": artifact_id,
        "markdown": artifact_store.artifact_markdown(artifact),
        "suggested_filename": f"{artifact_store.safe_filename(artifact.get('title') or 'artifact')}.md",
        "exported_path": artifact.get("obsidian_path"),
    }

@router.post("/{document_id}/artifacts/{artifact_id}/export-markdown")
def export_artifact_markdown(document_id: str, artifact_id: str, payload: ExportArtifactRequest) -> dict:
    _document_or_404(document_id)
    artifact = artifact_store.get_artifact(document_id, artifact_id)
    if not artifact:
        raise HTTPException(status_code=404, detail="Artifact not found.")
    result = {
        "markdown": artifact_store.artifact_markdown(artifact),
        "suggested_filename": f"{artifact_store.safe_filename(artifact.get('title') or 'artifact')}.md",
        "exported_path": artifact.get("obsidian_path"),
    }
    return {
        "status": "ok",
        "artifact_id": artifact_id,
        **result
    }
