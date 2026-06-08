"""Safe push-to-talk transcription provider dispatch."""

from __future__ import annotations

from typing import Any

from engine.settings.local_settings import get_settings
from engine.voice import cartesia_stt_provider, openai_provider
from engine.voice.providers import (
    TranscriptionError,
    TranscriptionRequest,
    future_provider_status,
)


MAX_AUDIO_BYTES = 25 * 1024 * 1024


class VoiceTranscriptionError(TranscriptionError):
    """Backward-compatible user-safe transcription request error."""


def _voice_settings() -> dict[str, Any]:
    data = get_settings().get("voice_input", {})
    return data if isinstance(data, dict) else {}


def _provider_id(settings: dict[str, Any]) -> str:
    return "cartesia"


def list_voice_providers() -> dict[str, Any]:
    full_settings = get_settings()
    providers = [
        cartesia_stt_provider.provider_status(full_settings),
    ]
    return {"current_provider": "cartesia", "providers": providers}


def _base_safety() -> dict[str, Any]:
    return {
        "explicit_user_initiated": True,
        "background_listening": False,
        "transcript_preview_required": True,
        "auto_execute": False,
        "wake_word_enabled": False,
        "clap_enabled": False,
    }


def get_voice_status() -> dict[str, Any]:
    """Return public voice-input status for Cartesia only."""
    full_settings = get_settings()
    status = cartesia_stt_provider.provider_status(full_settings)
    return {
        **status,
        "safety": _base_safety(),
        "retention": {
            "audio_saved_permanently": bool(status.get("store_audio", False)),
            "transcript_treated_like_typed_command": True,
        },
    }


def transcribe_audio(request: TranscriptionRequest) -> dict[str, Any]:
    """Transcribe audio through Cartesia Ink only."""
    full_settings = get_settings()
    return cartesia_stt_provider.transcribe(request, full_settings)

