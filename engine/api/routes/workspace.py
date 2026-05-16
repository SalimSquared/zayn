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
"""

from fastapi import APIRouter, HTTPException, Body
from pydantic import BaseModel
from typing import Optional

from engine.db import repository
from engine.storage import document_store

router = APIRouter(prefix="/documents", tags=["workspace"])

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
