"""Assistant API routes.

  GET  /assistant/status                  check configuration
  POST /documents/{document_id}/ask       ask the assistant a question
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Body, HTTPException
from pydantic import BaseModel

from engine.storage import document_store
from engine.db import repository
from engine.assistant.providers import get_assistant_status, generate_chat_response, AssistantConfigurationError, AssistantGenerationError
from engine.assistant.context_builder import build_context
from engine.assistant.prompts import SYSTEM_PROMPT, build_user_prompt

logger = logging.getLogger("zayn.assistant")

router = APIRouter(tags=["assistant"])


def _assistant_http_error(exc: Exception, status_code: int) -> HTTPException:
    detail = getattr(exc, "detail", None)
    return HTTPException(
        status_code=status_code,
        detail=detail if isinstance(detail, dict) else str(exc),
    )

class AskRequest(BaseModel):
    question: str | None = None
    active_segment_id: str | None = None
    mode: str = "ask"  # ask, explain, summarize, study_questions

@router.get("/assistant/status")
def assistant_status() -> dict:
    """Return the configuration status of the LLM assistant."""
    return get_assistant_status()

@router.get("/documents/{document_id}/assistant/messages")
def get_assistant_messages(document_id: str) -> list[dict]:
    """Return chronological message history for a document."""
    if not document_store.get_manifest_entry(document_id):
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")
    return repository.get_assistant_messages(document_id)

@router.post("/documents/{document_id}/ask")
async def ask_assistant(document_id: str, payload: AskRequest) -> dict:
    """Ask the assistant a question about the document."""
    if payload.mode == "ask" and not payload.question:
        raise HTTPException(status_code=400, detail="A question is required for 'ask' mode.")

    status = get_assistant_status()
    if not status["configured"]:
        raise HTTPException(status_code=400, detail=status["reason"])

    entry = document_store.get_manifest_entry(document_id)
    if entry is None:
        raise HTTPException(status_code=404, detail=f"Document not found: {document_id}")

    json_path = document_store.resolve_repo_path(entry["extracted_json_path"])
    if not json_path.exists():
        raise HTTPException(status_code=404, detail=f"Extracted JSON missing for document: {document_id}")

    try:
        parsed = document_store.load_extracted_json(json_path)
    except Exception as exc:
        logger.exception("Failed to read extracted JSON for %s", document_id)
        raise HTTPException(status_code=500, detail="Failed to read the extracted document JSON.") from exc

    # Filter out skipped segments
    segments = [s for s in parsed.get("segments", []) if not s.get("is_skipped")]
    
    document_title = parsed.get("document", {}).get("title", entry.get("original_filename", "Document"))

    context_text, included_ids, retrieved_ids = build_context(
        segments=segments,
        document_id=document_id,
        active_segment_id=payload.active_segment_id, 
        mode=payload.mode,
        question=payload.question
    )

    if not context_text:
        raise HTTPException(status_code=400, detail="No valid context found for this document.")

    user_prompt = build_user_prompt(
        mode=payload.mode,
        document_title=document_title,
        context_text=context_text,
        question=payload.question
    )

    if payload.question:
        # Save user message
        repository.save_assistant_message(
            document_id=document_id,
            role="user",
            content=payload.question,
            mode=payload.mode,
            active_segment_id=payload.active_segment_id,
            context_segment_ids=included_ids,
            provider=status["provider"],
            model=status["model"]
        )

    try:
        answer = await generate_chat_response(SYSTEM_PROMPT, user_prompt)
    except AssistantConfigurationError as exc:
        raise _assistant_http_error(exc, 400) from exc
    except AssistantGenerationError as exc:
        logger.exception("Assistant generation failed for document %s", document_id)
        raise _assistant_http_error(exc, 503) from exc

    # Save assistant message
    repository.save_assistant_message(
        document_id=document_id,
        role="assistant",
        content=answer,
        mode=payload.mode,
        active_segment_id=payload.active_segment_id,
        context_segment_ids=included_ids,
        provider=status["provider"],
        model=status["model"]
    )

    return {
        "status": "ok",
        "answer": answer,
        "mode": payload.mode,
        "document_id": document_id,
        "active_segment_id": payload.active_segment_id,
        "context_segment_ids": included_ids,
        "retrieval_used": len(retrieved_ids) > 0,
        "retrieved_segment_ids": retrieved_ids,
        "provider": status["provider"],
        "model": status["model"]
    }
