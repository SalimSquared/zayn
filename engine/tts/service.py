"""Provider selection for Zayn text-to-speech."""

from __future__ import annotations

from typing import Any

from engine.settings.local_settings import get_settings
from engine.tts import azure_speech_service
from engine.tts.chatterbox_service import (
    MissingVoiceReferenceError,
    TTSGenerationError,
    generate_benchmark_audio as generate_chatterbox_benchmark_audio,
    generate_segment_audio as generate_chatterbox_segment_audio,
    tts_status as chatterbox_status,
)

VALID_PROVIDERS = {"azure_speech", "chatterbox"}


def selected_provider(settings: dict[str, Any] | None = None) -> str:
    active = settings or get_settings()
    provider = active.get("tts", {}).get("provider", "azure_speech")
    return provider if provider in VALID_PROVIDERS else "azure_speech"


def generate_segment_audio(
    document_id: str,
    segment_id: str,
    text: str,
) -> dict[str, Any]:
    settings = get_settings()
    provider = selected_provider(settings)
    if provider == "chatterbox":
        return generate_chatterbox_segment_audio(document_id, segment_id, text)
    return azure_speech_service.generate_segment_audio(
        document_id=document_id,
        segment_id=segment_id,
        text=text,
        settings=settings,
    )


def generate_benchmark_audio(
    text: str,
    language: str | None = "en",
    provider: str | None = None,
    voice: str | None = None,
) -> dict[str, Any]:
    settings = get_settings()
    chosen = provider or selected_provider(settings)
    if chosen == "chatterbox":
        return generate_chatterbox_benchmark_audio(text, language)
    if chosen != "azure_speech":
        raise TTSGenerationError(
            "Unsupported TTS provider. Choose azure_speech or chatterbox.")
    return azure_speech_service.generate_benchmark_audio(
        text=text,
        language=language,
        settings=settings,
        voice=voice,
    )


def generate_message_audio(
    conversation_id: str,
    message_id: str,
    text: str,
) -> dict[str, Any]:
    settings = get_settings()
    provider = selected_provider(settings)
    if provider == "chatterbox":
        # The local experimental provider only has a generic short-text path.
        # Azure Ollie remains the intended/default voice for assistant replies.
        return generate_chatterbox_benchmark_audio(text, None)
    return azure_speech_service.generate_message_audio(
        conversation_id=conversation_id,
        message_id=message_id,
        text=text,
        settings=settings,
    )


def tts_status() -> dict[str, Any]:
    settings = get_settings()
    provider = selected_provider(settings)
    chatterbox = chatterbox_status()
    azure = azure_speech_service.status(settings)
    provider_label = (
        azure_speech_service.PROVIDER_LABEL
        if provider == "azure_speech"
        else "Experimental Local Chatterbox"
    )
    voice = (
        azure["voice"]
        if provider == "azure_speech"
        else chatterbox.get("voice", "zayn")
    )

    return {
        **chatterbox,
        "tts_provider": provider,
        "provider_label": provider_label,
        "voice": voice,
        "configured_device": (
            "cloud" if provider == "azure_speech"
            else chatterbox["configured_device"]
        ),
        "resolved_device": (
            "azure" if provider == "azure_speech"
            else chatterbox["resolved_device"]
        ),
        "azure_speech": azure,
        "chatterbox": chatterbox,
        "providers": {
            "azure_speech": {
                "label": azure_speech_service.PROVIDER_LABEL,
                "available": azure["sdk_available"],
                "configured": azure["configured"],
                "voice": azure["voice"],
            },
            "chatterbox": {
                "label": "Experimental Local Chatterbox",
                "available": True,
                "configured": chatterbox["voice_profile_ready"],
                "voice": "zayn",
            },
        },
    }


__all__ = [
    "MissingVoiceReferenceError",
    "TTSGenerationError",
    "generate_benchmark_audio",
    "generate_message_audio",
    "generate_segment_audio",
    "tts_status",
]
