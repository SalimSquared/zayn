"""Shared voice transcription provider types."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal


VoiceProviderId = Literal[
    "none",
    "openai",
    "cartesia",
    "groq_future",
    "local_whisper_future",
    "custom_endpoint_future",
]


@dataclass(frozen=True)
class TranscriptionRequest:
    filename: str
    content_type: str
    audio_bytes: bytes
    source: str = "companion_push_to_talk"
    surface: str = "unknown"
    duration_ms: int | None = None
    context: dict[str, Any] | None = None


class TranscriptionError(ValueError):
    """User-safe transcription error."""

    def __init__(self, message: str, *, error_code: str = "transcription_error") -> None:
        super().__init__(message)
        self.error_code = error_code


def future_provider_status(provider: VoiceProviderId, label: str) -> dict[str, Any]:
    return {
        "provider": provider,
        "provider_label": label,
        "configured": False,
        "status": "unavailable",
        "supports_transcription": False,
        "cloud": provider != "local_whisper_future",
        "local": provider == "local_whisper_future",
        "implemented": False,
        "privacy_note": "Coming in a later provider phase.",
        "retention_note": "No audio is sent because this provider is not active.",
        "supported_formats": [],
        "max_duration_seconds": 0,
        "max_audio_mb": 0,
        "supports_prompt": False,
        "user_message": f"{label} is planned but not implemented yet.",
    }

