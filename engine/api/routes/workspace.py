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
from engine.storage import document_store
from engine.assistant.providers import get_assistant_status, generate_chat_response, AssistantConfigurationError, AssistantGenerationError
from engine.assistant.context_builder import build_context
from engine.assistant.prompts import build_artifact_system_prompt, build_artifact_user_prompt
from engine.assistant.artifact_export import export_artifact_to_markdown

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

class ExportArtifactRequest(BaseModel):
    write_to_file: bool = False

@router.get("/{document_id}/artifacts")
def get_artifacts(document_id: str) -> list[dict]:
    if not document_store.get_manifest_entry(document_id):
        raise HTTPException(status_code=404, detail="Document not found.")
    return repository.list_study_artifacts(document_id)

@router.post("/{document_id}/artifacts/generate")
async def generate_artifact(document_id: str, payload: GenerateArtifactRequest) -> dict:
    valid_types = {"study_guide", "summary", "review_questions", "flashcards", "key_terms", "checklist"}
    if payload.artifact_type not in valid_types:
        raise HTTPException(status_code=400, detail=f"Invalid artifact_type: {payload.artifact_type}")

    status = get_assistant_status()
    if not status["configured"]:
        raise HTTPException(status_code=400, detail=status["reason"])

    entry = document_store.get_manifest_entry(document_id)
    if entry is None:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")

    json_path = document_store.resolve_repo_path(entry["extracted_json_path"])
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

    artifact = repository.create_study_artifact(
        document_id=document_id,
        artifact_type=payload.artifact_type,
        content=content,
        title=title,
        source_mode=payload.source_mode,
        active_segment_id=payload.active_segment_id,
        query=payload.query,
        context_segment_ids=list(set(included_ids + retrieved_ids)),
        provider=status["provider"],
        model=status["model"]
    )
    return artifact

@router.delete("/{document_id}/artifacts/{artifact_id}")
def delete_artifact(document_id: str, artifact_id: str) -> dict:
    deleted = repository.delete_study_artifact(document_id, artifact_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Artifact not found.")
    return {"status": "ok"}

@router.get("/{document_id}/artifacts/{artifact_id}/markdown")
def get_artifact_markdown(document_id: str, artifact_id: str) -> dict:
    artifact = repository.get_study_artifact(document_id, artifact_id)
    if not artifact:
        raise HTTPException(status_code=404, detail="Artifact not found.")
        
    entry = document_store.get_manifest_entry(document_id)
    title = entry.get("original_filename", "Document") if entry else "Document"
    
    result = export_artifact_to_markdown(
        artifact=artifact,
        document_title=title,
        original_pdf_name=entry.get("original_filename", "") if entry else "",
        write_to_file=False
    )
    return result

@router.post("/{document_id}/artifacts/{artifact_id}/export-markdown")
def export_artifact_markdown(document_id: str, artifact_id: str, payload: ExportArtifactRequest) -> dict:
    artifact = repository.get_study_artifact(document_id, artifact_id)
    if not artifact:
        raise HTTPException(status_code=404, detail="Artifact not found.")
        
    entry = document_store.get_manifest_entry(document_id)
    title = entry.get("original_filename", "Document") if entry else "Document"
    
    result = export_artifact_to_markdown(
        artifact=artifact,
        document_title=title,
        original_pdf_name=entry.get("original_filename", "") if entry else "",
        write_to_file=payload.write_to_file
    )
    
    if result.get("exported_path"):
        repository.update_study_artifact_export_path(document_id, artifact_id, result["exported_path"])
        
    return {
        "status": "ok",
        "artifact_id": artifact_id,
        **result
    }
