"""Push-to-talk voice input routes.

These routes expose the Phase I voice boundary. They do not fake transcripts
and they do not call external STT services without an explicit provider.
"""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from engine.voice.transcription import (
    VoiceTranscriptionError,
    get_voice_status,
    list_voice_providers,
    transcribe_audio,
)
from engine.voice.providers import TranscriptionError, TranscriptionRequest


router = APIRouter(tags=["voice"])


@router.get("/voice/status")
def voice_status() -> dict:
    """Return provider and safety status for in-app push-to-talk."""
    return get_voice_status()


@router.get("/voice/providers")
def voice_providers() -> dict:
    """Return implemented and future voice transcription provider slots."""
    return list_voice_providers()


@router.post("/voice/transcribe")
async def transcribe_voice_audio(
    audio: UploadFile = File(...),
    source: str = Form("companion_push_to_talk"),
    surface: str = Form("unknown"),
    duration_ms: int | None = Form(None),
    mime_type: str | None = Form(None),
    context_json: str | None = Form(None),
) -> dict:
    """Validate uploaded audio and return transcription if a provider exists."""
    try:
        context: dict[str, Any] | None = None
        if context_json:
            parsed = json.loads(context_json)
            context = parsed if isinstance(parsed, dict) else None
        audio_bytes = await audio.read()
        return transcribe_audio(
            TranscriptionRequest(
                filename=audio.filename or "push-to-talk",
                content_type=mime_type or audio.content_type or "",
                audio_bytes=audio_bytes,
                source=source,
                surface=surface,
                duration_ms=duration_ms,
                context=context,
            )
        )
    except (VoiceTranscriptionError, TranscriptionError, ValueError, json.JSONDecodeError) as exc:
        error_code = getattr(exc, "error_code", "voice_transcription_error")
        raise HTTPException(
            status_code=400,
            detail={"message": str(exc), "error_code": error_code},
        ) from exc
