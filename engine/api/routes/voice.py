"""Push-to-talk voice input routes.

These routes expose the Phase I voice boundary. They do not fake transcripts
and they do not call external STT services without an explicit provider.
"""

from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from engine.voice.transcription import (
    VoiceTranscriptionError,
    VoiceTranscriptionRequest,
    get_voice_status,
    transcribe_audio,
)


router = APIRouter(tags=["voice"])


@router.get("/voice/status")
def voice_status() -> dict:
    """Return provider and safety status for in-app push-to-talk."""
    return get_voice_status()


@router.post("/voice/transcribe")
async def transcribe_voice_audio(
    audio: UploadFile = File(...),
    source: str = Form("companion_push_to_talk"),
    surface: str = Form("unknown"),
    duration_ms: int | None = Form(None),
    mime_type: str | None = Form(None),
) -> dict:
    """Validate uploaded audio and return transcription if a provider exists."""
    try:
        audio_bytes = await audio.read()
        return transcribe_audio(
            VoiceTranscriptionRequest(
                filename=audio.filename or "push-to-talk",
                content_type=mime_type or audio.content_type or "",
                audio_bytes=audio_bytes,
                source=source,
                surface=surface,
                duration_ms=duration_ms,
            )
        )
    except VoiceTranscriptionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

