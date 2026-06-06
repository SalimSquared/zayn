"""OpenAI transcription provider for Zayn push-to-talk."""

from __future__ import annotations

import json
import socket
import time
import urllib.error
import urllib.request
import uuid
from typing import Any

from engine.voice.context_pack import build_voice_context_prompt
from engine.voice.providers import TranscriptionError, TranscriptionRequest


OPENAI_TRANSCRIPTION_URL = "https://api.openai.com/v1/audio/transcriptions"
SUPPORTED_AUDIO_TYPES = {
    "audio/webm",
    "audio/webm;codecs=opus",
    "audio/mp4",
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/ogg",
    "audio/m4a",
    "video/mp4",
}
MAX_AUDIO_MB = 25
MAX_DURATION_SECONDS = 360
OPENAI_TIMEOUT_SECONDS = 30


def _configured_key(settings: dict[str, Any]) -> str:
    return str(settings.get("openai_transcription_api_key") or "").strip()


def configured_model(settings: dict[str, Any]) -> str:
    model = str(settings.get("openai_transcription_model") or "").strip()
    return model or "gpt-4o-transcribe"


def max_duration_seconds(settings: dict[str, Any]) -> int:
    try:
        value = int(settings.get("voice_transcription_max_duration_seconds", 90))
    except (TypeError, ValueError):
        value = 90
    return max(1, min(value, MAX_DURATION_SECONDS))


def provider_status(settings: dict[str, Any]) -> dict[str, Any]:
    key_ready = bool(_configured_key(settings))
    status = "ready" if key_ready else "missing_key"
    return {
        "provider": "openai",
        "provider_label": "OpenAI",
        "configured": key_ready,
        "status": status,
        "supports_transcription": key_ready,
        "cloud": True,
        "local": False,
        "implemented": True,
        "model": configured_model(settings),
        "privacy_note": "Cloud transcription sends audio to OpenAI only after you press Talk.",
        "retention_note": "Zayn does not store raw push-to-talk audio by default.",
        "supported_formats": sorted(SUPPORTED_AUDIO_TYPES),
        "max_duration_seconds": max_duration_seconds(settings),
        "max_audio_mb": MAX_AUDIO_MB,
        "supports_prompt": True,
        "language": str(settings.get("voice_transcription_language") or "").strip(),
        "store_audio": bool(settings.get("voice_transcription_store_audio", False)),
        "show_provider_badge": bool(settings.get("voice_transcription_show_provider_badge", True)),
        "user_message": (
            "OpenAI transcription is ready."
            if key_ready
            else "Add an OpenAI transcription key in Settings to use push-to-talk transcription."
        ),
    }


def _validate_request(request: TranscriptionRequest, settings: dict[str, Any]) -> None:
    if not request.audio_bytes:
        raise TranscriptionError("Audio was empty. Try push-to-talk again.", error_code="openai_empty_audio")
    if len(request.audio_bytes) > MAX_AUDIO_MB * 1024 * 1024:
        raise TranscriptionError("Audio is too large for OpenAI transcription.", error_code="openai_payload_too_large")
    if request.duration_ms is not None and request.duration_ms > max_duration_seconds(settings) * 1000:
        raise TranscriptionError("Recording is longer than the configured transcription limit.", error_code="openai_audio_too_long")
    content_type = (request.content_type or "").lower().strip()
    bare_type = content_type.split(";", 1)[0]
    if content_type not in SUPPORTED_AUDIO_TYPES and bare_type not in SUPPORTED_AUDIO_TYPES:
        raise TranscriptionError("Unsupported audio format for OpenAI transcription.", error_code="openai_bad_audio")


def _multipart_body(fields: dict[str, str], file_field: str, filename: str, content_type: str, data: bytes) -> tuple[bytes, str]:
    boundary = f"----zayn-{uuid.uuid4().hex}"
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


def _post_openai_transcription(api_key: str, fields: dict[str, str], filename: str, content_type: str, data: bytes, timeout_seconds: int = OPENAI_TIMEOUT_SECONDS) -> dict[str, Any]:
    body, boundary = _multipart_body(fields, "file", filename, content_type, data)
    request = urllib.request.Request(
        OPENAI_TRANSCRIPTION_URL,
        data=body,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
            "Accept": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=timeout_seconds) as response:  # noqa: S310 - fixed official API URL.
        raw = response.read().decode("utf-8")
    parsed = json.loads(raw or "{}")
    if not isinstance(parsed, dict):
        raise TranscriptionError("OpenAI returned an invalid transcription response.", error_code="openai_invalid_response")
    return parsed


def _map_http_error(exc: urllib.error.HTTPError) -> TranscriptionError:
    error_msg = ""
    try:
        error_body = exc.read().decode("utf-8", errors="ignore")
        if error_body:
            parsed = json.loads(error_body)
            error_msg = parsed.get("error", {}).get("message", "")
    except Exception:
        pass
    
    prefix = ""
    if exc.code in {401, 403}:
        prefix = "OpenAI rejected the transcription API key."
        return TranscriptionError(f"{prefix} {error_msg}".strip(), error_code="openai_unauthorized")
    if exc.code == 413:
        prefix = "OpenAI rejected the audio as too large."
        return TranscriptionError(f"{prefix} {error_msg}".strip(), error_code="openai_payload_too_large")
    if exc.code == 429:
        prefix = "OpenAI transcription rate limit reached. Try again later."
        return TranscriptionError(f"{prefix} {error_msg}".strip(), error_code="openai_rate_limited")
    if 500 <= exc.code <= 599:
        prefix = f"OpenAI transcription is temporarily unavailable (HTTP {exc.code})."
        return TranscriptionError(f"{prefix} {error_msg}".strip(), error_code="openai_unavailable")
    
    fallback = f"OpenAI transcription failed (HTTP {exc.code})."
    return TranscriptionError(f"{fallback} {error_msg}".strip(), error_code="openai_request_failed")


def transcribe(request: TranscriptionRequest, settings: dict[str, Any]) -> dict[str, Any]:
    api_key = _configured_key(settings)
    if not api_key:
        raise TranscriptionError("Add an OpenAI transcription key in Settings.", error_code="openai_missing_key")
    _validate_request(request, settings)

    fields = {"model": configured_model(settings)}
    language = str(settings.get("voice_transcription_language") or "").strip()
    if language:
        fields["language"] = language
    prompt = build_voice_context_prompt(request.context, settings)
    if prompt:
        fields["prompt"] = prompt

    started = time.perf_counter()
    try:
        response = _post_openai_transcription(api_key, fields, request.filename, request.content_type, request.audio_bytes)
    except urllib.error.HTTPError as exc:
        raise _map_http_error(exc) from exc
    except TimeoutError as exc:
        raise TranscriptionError("OpenAI transcription timed out. Try again.", error_code="openai_timeout") from exc
    except socket.timeout as exc:
        raise TranscriptionError("OpenAI transcription timed out. Try again.", error_code="openai_timeout") from exc
    except urllib.error.URLError as exc:
        reason = getattr(exc, "reason", None)
        if isinstance(reason, TimeoutError | socket.timeout):
            raise TranscriptionError("OpenAI transcription timed out. Try again.", error_code="openai_timeout") from exc
        reason_str = str(reason) if reason else str(exc)
        raise TranscriptionError(f"Could not reach OpenAI transcription: {reason_str}", error_code="openai_unavailable") from exc
    except json.JSONDecodeError as exc:
        raise TranscriptionError("OpenAI returned invalid JSON.", error_code="openai_invalid_response") from exc
    processing_ms = round((time.perf_counter() - started) * 1000)
    text = str(response.get("text") or "").strip()
    if not text:
        return {
            "status": "error",
            "text": "",
            "provider": "openai",
            "provider_label": "OpenAI",
            "model": fields["model"],
            "processing_ms": processing_ms,
            "duration_ms": request.duration_ms,
            "source": request.source,
            "surface": request.surface,
            "cloud": True,
            "error_code": "openai_empty_transcript",
            "user_message": "OpenAI returned an empty transcript. Try again.",
        }
    return {
        "status": "completed",
        "text": text,
        "provider": "openai",
        "provider_label": "OpenAI",
        "model": fields["model"],
        "detected_language": response.get("language"),
        "processing_ms": processing_ms,
        "duration_ms": request.duration_ms,
        "source": request.source,
        "surface": request.surface,
        "cloud": True,
        "user_message": None,
    }
