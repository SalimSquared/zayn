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
    provider = str(settings.get("voice_transcription_provider") or "none").strip().lower()
    if provider in {"none", "openai", "cartesia", "groq_future", "local_whisper_future", "custom_endpoint_future"}:
        return provider
    return "none"


def list_voice_providers() -> dict[str, Any]:
    settings = _voice_settings()
    current = _provider_id(settings)
    providers = [
        {
            "provider": "none",
            "provider_label": "None",
            "implemented": True,
            "cloud": False,
            "local": True,
            "user_message": "No speech-to-text provider is configured.",
        },
        openai_provider.provider_status(settings),
        cartesia_stt_provider.provider_status(settings),
        future_provider_status("groq_future", "Groq"),
        future_provider_status("local_whisper_future", "Local Whisper"),
        future_provider_status("custom_endpoint_future", "Custom endpoint"),
    ]
    return {"current_provider": current, "providers": providers}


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
    """Return public voice-input status without exposing provider secrets."""
    full_settings = get_settings()
    settings = full_settings.get("voice_input", {})
    provider = _provider_id(settings)
    if provider == "openai":
        status = openai_provider.provider_status(settings)
    elif provider == "cartesia":
        status = cartesia_stt_provider.provider_status(full_settings)
    elif provider == "groq_future":
        status = future_provider_status("groq_future", "Groq")
    elif provider == "local_whisper_future":
        status = future_provider_status("local_whisper_future", "Local Whisper")
    elif provider == "custom_endpoint_future":
        status = future_provider_status("custom_endpoint_future", "Custom endpoint")
    else:
        status = {
            "provider": "none",
            "provider_label": "Not configured",
            "configured": False,
            "status": "unavailable",
            "supports_transcription": False,
            "cloud": False,
            "local": True,
            "implemented": True,
            "model": "",
            "privacy_note": "No audio leaves Zayn because no provider is configured.",
            "retention_note": "No audio is stored by the push-to-talk foundation.",
            "supported_formats": [],
            "max_duration_seconds": 0,
            "max_audio_mb": 0,
            "supports_prompt": False,
            "language": "",
            "store_audio": False,
            "show_provider_badge": True,
            "user_message": "No transcription provider is configured yet.",
        }
    return {
        **status,
        "safety": _base_safety(),
        "retention": {
            "audio_saved_permanently": bool(status.get("store_audio", False)),
            "transcript_treated_like_typed_command": True,
        },
    }


def transcribe_audio(request: TranscriptionRequest) -> dict[str, Any]:
    """Transcribe push-to-talk audio through the configured provider."""
    full_settings = get_settings()
    settings = full_settings.get("voice_input", {})
    provider = _provider_id(settings)
    if provider == "none":
        status = get_voice_status()
        return {
            "status": status["status"],
            "text": "",
            "provider": status["provider"],
            "provider_label": status["provider_label"],
            "confidence": None,
            "duration_ms": request.duration_ms,
            "source": request.source,
            "surface": request.surface,
            "user_message": status["user_message"],
        }
    if provider == "openai":
        return openai_provider.transcribe(request, settings)
    if provider == "cartesia":
        return cartesia_stt_provider.transcribe(request, full_settings)
    raise VoiceTranscriptionError(
        f"{get_voice_status()['provider_label']} is planned but not implemented yet.",
        error_code=f"{provider}_unavailable",
    )

