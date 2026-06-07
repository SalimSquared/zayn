"""Cartesia Ink transcription provider for Zayn push-to-talk."""

from __future__ import annotations

import json
import socket
import time
import urllib.error
import urllib.request
import uuid
import logging
from typing import Any

from engine.voice.providers import TranscriptionError, TranscriptionRequest


logger = logging.getLogger("zayn.stt")

CARTESIA_TRANSCRIPTION_URL = "https://api.cartesia.ai/stt"
# Based on OpenAI provider but restricted to what Cartesia is known to support
SUPPORTED_AUDIO_TYPES = {
    "audio/webm",
    "audio/webm;codecs=opus",
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/flac",
    "audio/m4a",
}
MAX_AUDIO_MB = 25
MAX_DURATION_SECONDS = 360
CARTESIA_TIMEOUT_SECONDS = 30
# Version from official docs for STT
CARTESIA_STT_VERSION = "2024-06-10"


def _configured_key(settings: dict[str, Any]) -> str:
    # Handle both full settings and voice_input slice
    voice_input = settings.get("voice_input")
    if isinstance(voice_input, dict):
        cartesia = voice_input.get("cartesia", {})
    else:
        # We were likely passed the voice_input slice directly
        cartesia = settings.get("cartesia", {})
    
    key = cartesia.get("api_key") or ""
    if not key:
        # Fallback to TTS Cartesia key if available (only works if full settings passed)
        tts = settings.get("tts", {})
        if isinstance(tts, dict):
            key = tts.get("cartesia", {}).get("api_key") or ""
    return str(key).strip()


def configured_model(settings: dict[str, Any]) -> str:
    # Handle both full settings and voice_input slice
    voice_input = settings.get("voice_input")
    if isinstance(voice_input, dict):
        cartesia = voice_input.get("cartesia", {})
    else:
        cartesia = settings.get("cartesia", {})
    return str(cartesia.get("model_id") or "ink-whisper").strip()


def max_duration_seconds(settings: dict[str, Any]) -> int:
    try:
        value = int(settings.get("voice_transcription_max_duration_seconds", 90))
    except (TypeError, ValueError):
        value = 90
    return max(1, min(value, MAX_DURATION_SECONDS))


def provider_status(settings: dict[str, Any]) -> dict[str, Any]:
    key_ready = bool(_configured_key(settings))
    status = "ready" if key_ready else "missing_key"
    voice_input = settings.get("voice_input", {})
    cartesia = voice_input.get("cartesia", {})
    
    return {
        "provider": "cartesia",
        "provider_label": "Cartesia Ink",
        "configured": key_ready,
        "status": status,
        "supports_transcription": key_ready,
        "cloud": True,
        "local": False,
        "implemented": True,
        "model": configured_model(settings),
        "privacy_note": "Cloud transcription sends audio to Cartesia only after you press Talk.",
        "retention_note": "Zayn does not store raw push-to-talk audio by default.",
        "supported_formats": sorted(SUPPORTED_AUDIO_TYPES),
        "max_duration_seconds": max_duration_seconds(settings),
        "max_audio_mb": MAX_AUDIO_MB,
        "supports_prompt": False, # Cartesia Ink might not support prompts like Whisper
        "language": str(cartesia.get("language") or "en").strip(),
        "store_audio": bool(settings.get("voice_transcription_store_audio", False)),
        "show_provider_badge": bool(settings.get("voice_transcription_show_provider_badge", True)),
        "user_message": (
            "Cartesia Ink is ready."
            if key_ready
            else "Add a Cartesia API key in Settings to use Ink transcription."
        ),
    }


def _validate_request(request: TranscriptionRequest, settings: dict[str, Any]) -> None:
    if not request.audio_bytes:
        raise TranscriptionError("Audio was empty. Try push-to-talk again.", error_code="cartesia_empty_audio")
    if len(request.audio_bytes) > MAX_AUDIO_MB * 1024 * 1024:
        raise TranscriptionError("Audio is too large for Cartesia transcription.", error_code="cartesia_payload_too_large")
    if request.duration_ms is not None and request.duration_ms > max_duration_seconds(settings) * 1000:
        raise TranscriptionError("Recording is longer than the configured transcription limit.", error_code="cartesia_audio_too_long")
    content_type = (request.content_type or "").lower().strip()
    bare_type = content_type.split(";", 1)[0]
    if content_type not in SUPPORTED_AUDIO_TYPES and bare_type not in SUPPORTED_AUDIO_TYPES:
        # We might want to be more lenient if we know Cartesia handles common formats
        logger.warning("Potentially unsupported audio format for Cartesia: %s", content_type)


def _multipart_body(fields: dict[str, str], file_field: str, filename: str, content_type: str, data: bytes) -> tuple[bytes, str]:
    boundary = f"----zayn-cartesia-{uuid.uuid4().hex}"
    chunks: list[bytes] = []
    for name, value in fields.items():
        chunks.extend([
            f"--{boundary}\r\n".encode(),
            f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode(),
            value.encode("utf-8"),
            b"\r\n",
        ])
    safe_filename = filename.replace('"', "")
    chunks.extend([
        f"--{boundary}\r\n".encode(),
        f'Content-Disposition: form-data; name="{file_field}"; filename="{safe_filename}"\r\n'.encode(),
        f"Content-Type: {content_type or 'application/octet-stream'}\r\n\r\n".encode(),
        data,
        b"\r\n",
        f"--{boundary}--\r\n".encode(),
    ])
    return b"".join(chunks), boundary


def _post_cartesia_transcription(api_key: str, fields: dict[str, str], filename: str, content_type: str, data: bytes, timeout_seconds: int = CARTESIA_TIMEOUT_SECONDS) -> dict[str, Any]:
    body, boundary = _multipart_body(fields, "file", filename, content_type, data)
    request = urllib.request.Request(
        CARTESIA_TRANSCRIPTION_URL,
        data=body,
        headers={
            "X-API-Key": api_key,
            "Cartesia-Version": CARTESIA_STT_VERSION,
            "Content-Type": f"multipart/form-data; boundary={boundary}",
            "Accept": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=timeout_seconds) as response:
        raw = response.read().decode("utf-8")
    parsed = json.loads(raw or "{}")
    if not isinstance(parsed, dict):
        raise TranscriptionError("Cartesia returned an invalid transcription response.", error_code="cartesia_invalid_response")
    return parsed


def _map_http_error(exc: urllib.error.HTTPError) -> TranscriptionError:
    error_msg = ""
    try:
        error_body = exc.read().decode("utf-8", errors="ignore")
        if error_body:
            parsed = json.loads(error_body)
            # Adjust based on actual Cartesia error response shape
            error_msg = parsed.get("message") or parsed.get("error", {}).get("message", "")
    except Exception:
        pass
    
    prefix = ""
    if exc.code in {401, 403}:
        prefix = "Cartesia rejected the transcription API key."
        return TranscriptionError(f"{prefix} {error_msg}".strip(), error_code="cartesia_unauthorized")
    if exc.code == 413:
        prefix = "Cartesia rejected the audio as too large."
        return TranscriptionError(f"{prefix} {error_msg}".strip(), error_code="cartesia_payload_too_large")
    if exc.code == 429:
        prefix = "Cartesia transcription rate limit reached. Try again later."
        return TranscriptionError(f"{prefix} {error_msg}".strip(), error_code="cartesia_rate_limited")
    if 500 <= exc.code <= 599:
        prefix = f"Cartesia transcription is temporarily unavailable (HTTP {exc.code})."
        return TranscriptionError(f"{prefix} {error_msg}".strip(), error_code="cartesia_unavailable")
    
    fallback = f"Cartesia transcription failed (HTTP {exc.code})."
    return TranscriptionError(f"{fallback} {error_msg}".strip(), error_code="cartesia_request_failed")


def transcribe(request: TranscriptionRequest, settings: dict[str, Any]) -> dict[str, Any]:
    api_key = _configured_key(settings)
    if not api_key:
        raise TranscriptionError("Add a Cartesia API key in Settings.", error_code="cartesia_missing_key")
    _validate_request(request, settings)

    fields = {"model": configured_model(settings)}
    voice_input = settings.get("voice_input", {})
    cartesia = voice_input.get("cartesia", {})
    language = str(cartesia.get("language") or "en").strip()
    if language:
        fields["language"] = language

    started = time.perf_counter()
    try:
        response = _post_cartesia_transcription(api_key, fields, request.filename, request.content_type, request.audio_bytes)
    except urllib.error.HTTPError as exc:
        raise _map_http_error(exc) from exc
    except (TimeoutError, socket.timeout) as exc:
        raise TranscriptionError("Cartesia transcription timed out. Try again.", error_code="cartesia_timeout") from exc
    except urllib.error.URLError as exc:
        reason = getattr(exc, "reason", None)
        if isinstance(reason, TimeoutError | socket.timeout):
            raise TranscriptionError("Cartesia transcription timed out. Try again.", error_code="cartesia_timeout") from exc
        reason_str = str(reason) if reason else str(exc)
        raise TranscriptionError(f"Could not reach Cartesia transcription: {reason_str}", error_code="cartesia_unavailable") from exc
    except json.JSONDecodeError as exc:
        raise TranscriptionError("Cartesia returned invalid JSON.", error_code="cartesia_invalid_response") from exc
    
    processing_ms = round((time.perf_counter() - started) * 1000)
    text = str(response.get("text") or "").strip()
    if not text:
        return {
            "status": "error",
            "text": "",
            "provider": "cartesia",
            "provider_label": "Cartesia Ink",
            "provider_requested": "cartesia",
            "provider_used": "cartesia",
            "model": fields["model"],
            "endpoint": CARTESIA_TRANSCRIPTION_URL,
            "processing_ms": processing_ms,
            "duration_ms": request.duration_ms,
            "source": request.source,
            "surface": request.surface,
            "cloud": True,
            "error_code": "cartesia_empty_transcript",
            "user_message": "Cartesia returned an empty transcript. Try again.",
        }
    return {
        "status": "completed",
        "text": text,
        "provider": "cartesia",
        "provider_label": "Cartesia Ink",
        "provider_requested": "cartesia",
        "provider_used": "cartesia",
        "model": fields["model"],
        "endpoint": CARTESIA_TRANSCRIPTION_URL,
        "detected_language": response.get("language"),
        "processing_ms": processing_ms,
        "duration_ms": request.duration_ms,
        "source": request.source,
        "surface": request.surface,
        "cloud": True,
        "user_message": None,
    }
