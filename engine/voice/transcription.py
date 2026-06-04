"""Safe push-to-talk transcription status and provider boundary.

Phase I intentionally does not invent a speech-to-text provider. The API
surface is real, but transcription stays unavailable until a configured STT
provider is added in a later phase.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


ALLOWED_AUDIO_MIME_TYPES = {
    "audio/webm",
    "audio/webm;codecs=opus",
    "audio/mp4",
    "audio/mpeg",
    "audio/ogg",
    "audio/wav",
    "audio/x-wav",
}

MAX_AUDIO_BYTES = 25 * 1024 * 1024


class VoiceTranscriptionError(ValueError):
    """User-safe transcription request error."""


@dataclass(frozen=True)
class VoiceTranscriptionRequest:
    filename: str
    content_type: str
    audio_bytes: bytes
    source: str = "companion_push_to_talk"
    surface: str = "unknown"
    duration_ms: int | None = None


def get_voice_status() -> dict[str, Any]:
    """Return public voice-input status without exposing provider secrets."""
    return {
        "status": "unavailable",
        "provider": "not_configured",
        "provider_label": "Not configured",
        "configured": False,
        "supports_transcription": False,
        "user_message": "No transcription provider is configured yet.",
        "safety": {
            "explicit_user_initiated": True,
            "background_listening": False,
            "transcript_preview_required": True,
            "auto_execute": False,
            "wake_word_enabled": False,
            "clap_enabled": False,
        },
        "retention": {
            "audio_saved_permanently": False,
            "transcript_treated_like_typed_command": True,
        },
    }


def transcribe_audio(request: VoiceTranscriptionRequest) -> dict[str, Any]:
    """Validate an audio upload and return a truthful unavailable response."""
    audio = request.audio_bytes or b""
    if not audio:
        raise VoiceTranscriptionError("Audio was empty. Try push-to-talk again.")
    if len(audio) > MAX_AUDIO_BYTES:
        raise VoiceTranscriptionError("Audio is too large for this push-to-talk request.")

    content_type = (request.content_type or "").split(";")[0].strip().lower()
    full_content_type = (request.content_type or "").strip().lower()
    if content_type not in ALLOWED_AUDIO_MIME_TYPES and full_content_type not in ALLOWED_AUDIO_MIME_TYPES:
        raise VoiceTranscriptionError(
            "Unsupported audio format. Zayn accepts WebM, MP4, Ogg, MPEG, or WAV audio."
        )

    status = get_voice_status()
    return {
        "status": status["status"],
        "text": "",
        "provider": status["provider"],
        "confidence": None,
        "duration_ms": request.duration_ms,
        "source": request.source,
        "surface": request.surface,
        "user_message": status["user_message"],
    }

