"""Provider selection for Zayn text-to-speech."""

from __future__ import annotations

import hashlib
import wave
from pathlib import Path
from typing import Any

from engine.settings.local_settings import get_settings
from engine.storage import audio_store
from engine.tts import azure_speech_service, cartesia_service
from engine.tts.chatterbox_service import (
    MissingVoiceReferenceError,
    TTSGenerationError,
    generate_benchmark_audio as generate_chatterbox_benchmark_audio,
    generate_segment_audio as generate_chatterbox_segment_audio,
    tts_status as chatterbox_status,
)

# Maximum chars sent to the TTS provider in a single request.
# Azure Speech handles up to ~10 min of audio; 4 500 chars ≈ 3–4 min — safe headroom.
_CHUNK_MAX_CHARS = 4_500


def _split_on_sentences(text: str, max_chars: int) -> list[str]:
    """Split a single block of text into sentence-sized chunks ≤ max_chars."""
    # Split on '. ', '! ', '? ' to find sentence endings.
    import re
    sentences = re.split(r'(?<=[.!?])\s+', text)
    chunks: list[str] = []
    buf = ""
    for sent in sentences:
        if not buf:
            buf = sent
        elif len(buf) + 1 + len(sent) <= max_chars:
            buf = f"{buf} {sent}"
        else:
            if buf:
                chunks.append(buf)
            # If a single sentence is itself too long, split it hard.
            if len(sent) > max_chars:
                for i in range(0, len(sent), max_chars):
                    chunks.append(sent[i:i + max_chars])
                buf = ""
            else:
                buf = sent
    if buf:
        chunks.append(buf)
    return chunks or [text]


def _split_tts_chunks(text: str, max_chars: int = _CHUNK_MAX_CHARS) -> list[str]:
    """Split *text* into chunks ≤ max_chars on paragraph / sentence boundaries."""
    if len(text) <= max_chars:
        return [text]

    # Split on paragraph boundaries first.
    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    chunks: list[str] = []
    current = ""

    for para in paragraphs:
        # A single paragraph that's too long gets sentence-split immediately.
        if len(para) > max_chars:
            if current:
                chunks.append(current)
                current = ""
            chunks.extend(_split_on_sentences(para, max_chars))
            continue

        if not current:
            current = para
        elif len(current) + 2 + len(para) <= max_chars:
            current = f"{current}\n\n{para}"
        else:
            chunks.append(current)
            current = para

    if current:
        # The accumulated current might still be too long (single no-\n\n block).
        if len(current) > max_chars:
            chunks.extend(_split_on_sentences(current, max_chars))
        else:
            chunks.append(current)

    return chunks or [text]


def _concatenate_wavs(paths: list[Path], output: Path) -> None:
    """Merge multiple WAV files (same format) into *output* by appending PCM frames."""
    output.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(paths[0]), "rb") as first:
        params = first.getparams()
        all_frames = first.readframes(first.getnframes())

    for path in paths[1:]:
        with wave.open(str(path), "rb") as wf:
            all_frames += wf.readframes(wf.getnframes())

    with wave.open(str(output), "wb") as out:
        out.setparams(params)
        out.writeframes(all_frames)

VALID_PROVIDERS = {"azure_speech", "cartesia", "chatterbox", "none"}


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
    if provider == "none":
        raise TTSGenerationError("Speech output is disabled in Settings.")
    if provider == "chatterbox":
        return generate_chatterbox_segment_audio(document_id, segment_id, text)
    if provider == "cartesia":
        return cartesia_service.generate_segment_audio(
            document_id=document_id,
            segment_id=segment_id,
            text=text,
            settings=settings,
        )
    if provider == "azure_speech":
        return azure_speech_service.generate_segment_audio(
            document_id=document_id,
            segment_id=segment_id,
            text=text,
            settings=settings,
        )
    raise TTSGenerationError(f"Unsupported TTS provider: {provider}")


def generate_benchmark_audio(
    text: str,
    language: str | None = "en",
    provider: str | None = None,
    voice: str | None = None,
) -> dict[str, Any]:
    settings = get_settings()
    chosen = provider or selected_provider(settings)
    if chosen == "none":
        raise TTSGenerationError(
            "Speech output is disabled. Choose a supported provider in Settings."
        )
    if chosen == "chatterbox":
        return generate_chatterbox_benchmark_audio(text, language)
    if chosen == "cartesia":
        return cartesia_service.generate_benchmark_audio(
            text=text,
            language=language,
            settings=settings,
            voice=voice,
        )
    if chosen != "azure_speech":
        raise TTSGenerationError(
            f"TTS provider '{chosen}' is not supported for benchmarking. "
            "Choose azure_speech, cartesia or chatterbox.")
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
    if provider == "none":
        raise TTSGenerationError("Speech output is disabled in Settings.")
    if provider == "chatterbox":
        # The local experimental provider only has a generic short-text path.
        # Azure Ollie remains the intended/default voice for assistant replies.
        return generate_chatterbox_benchmark_audio(text, None)
    
    # 1. Split text into manageable chunks
    chunks = _split_tts_chunks(text)
    
    # 2. Generate audio for each chunk
    results: list[dict[str, Any]] = []
    for i, chunk in enumerate(chunks):
        chunk_message_id = f"{message_id}__chunk{i}" if len(chunks) > 1 else message_id
        
        if provider == "cartesia":
            results.append(cartesia_service.generate_message_audio(
                conversation_id=conversation_id,
                message_id=chunk_message_id,
                text=chunk,
                settings=settings,
            ))
        elif provider == "azure_speech":
            results.append(azure_speech_service.generate_message_audio(
                conversation_id=conversation_id,
                message_id=chunk_message_id,
                text=chunk,
                settings=settings,
            ))
        else:
            raise TTSGenerationError(f"Provider {provider} is not supported for message audio.")

    # 3. If only one chunk, return it directly
    if len(results) == 1:
        return results[0]

    # 4. Merge multiple chunks into a single WAV file
    # Build a deterministic merged-file name based on the full text hash.
    text_hash = hashlib.sha256(text.encode()).hexdigest()[:16]
    merged_filename = f"merged__{conversation_id}__{message_id}__{text_hash}.wav"
    merged_path = audio_store.message_audio_path(merged_filename)

    if not merged_path.exists():
        chunk_paths = [
            audio_store.message_audio_path(r["filename"]) for r in results
        ]
        _concatenate_wavs(chunk_paths, merged_path)

    first = results[0]
    return {
        **first,
        "filename": merged_filename,
        "audio_path": audio_store.repo_relative(merged_path),
        "cached": merged_path.exists(),
        "chunks": len(chunks),
    }


def tts_status() -> dict[str, Any]:
    settings = get_settings()
    provider = selected_provider(settings)
    chatterbox = chatterbox_status()
    azure = azure_speech_service.status(settings)
    cartesia = cartesia_service.status(settings)
    
    if provider == "none":
        provider_label = "Speech Output Disabled"
    elif provider == "azure_speech":
        provider_label = azure_speech_service.PROVIDER_LABEL
    elif provider == "cartesia":
        provider_label = cartesia_service.PROVIDER_LABEL
    else:
        provider_label = "Experimental Local Chatterbox"

    voice = (
        azure["voice"]
        if provider == "azure_speech"
        else cartesia["voice_id"]
        if provider == "cartesia"
        else chatterbox.get("voice", "zayn")
    )

    return {
        **chatterbox,
        "tts_provider": provider,
        "provider_label": provider_label,
        "voice": voice,
        "configured_device": (
            "cloud" if provider in {"azure_speech", "cartesia"}
            else "none" if provider == "none"
            else chatterbox["configured_device"]
        ),
        "resolved_device": (
            "azure" if provider == "azure_speech"
            else "cartesia" if provider == "cartesia"
            else "none" if provider == "none"
            else chatterbox["resolved_device"]
        ),
        "azure_speech": azure,
        "cartesia": cartesia,
        "chatterbox": chatterbox,
        "providers": {
            "azure_speech": {
                "label": azure_speech_service.PROVIDER_LABEL,
                "available": azure["sdk_available"],
                "configured": azure["configured"],
                "voice": azure["voice"],
            },
            "cartesia": {
                "label": cartesia_service.PROVIDER_LABEL,
                "available": True,
                "configured": cartesia["configured"],
                "voice": cartesia["voice_id"],
            },
            "chatterbox": {
                "label": "Experimental Local Chatterbox",
                "available": True,
                "configured": chatterbox["voice_profile_ready"],
                "voice": "zayn",
            },
            "none": {
                "label": "None (Disabled)",
                "available": True,
                "configured": True,
                "voice": "n/a",
            }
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
