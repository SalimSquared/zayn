"""Cartesia Sonic provider for Zayn text-to-speech."""

from __future__ import annotations

import logging
import time
from pathlib import Path
from typing import Any

import requests

from engine.storage import audio_store
from engine.tts.chatterbox_service import TTSGenerationError, detect_language

logger = logging.getLogger("zayn.tts")

PROVIDER_ID = "cartesia"
PROVIDER_LABEL = "Zayn Voice - Cartesia Sonic"
DEFAULT_MODEL = "sonic-3.5"
DEFAULT_VOICE = "7cf0e2b1-8daf-4fe4-89ad-f6039398f359"
DEFAULT_OUTPUT_FORMAT = "wav"
DEFAULT_ENCODING = "pcm_s16le"
DEFAULT_SAMPLE_RATE = 44100
DEFAULT_API_VERSION = "2026-03-01"


def _now_ms() -> float:
    return time.perf_counter() * 1000


def _settings_block(settings: dict[str, Any]) -> dict[str, Any]:
    # Handle both full settings and tts slice
    tts = settings.get("tts")
    if isinstance(tts, dict):
        cartesia = tts.get("cartesia", {})
    else:
        # We were likely passed the tts slice directly
        cartesia = settings.get("cartesia", {})
        
    api_key = (cartesia.get("api_key") or "").strip()
    if not api_key:
        # Fallback to STT Cartesia key if available (only works if full settings passed)
        voice_input = settings.get("voice_input", {})
        if isinstance(voice_input, dict):
            api_key = voice_input.get("cartesia", {}).get("api_key") or ""
            
    return {
        "api_key": str(api_key).strip(),
        "model_id": (cartesia.get("model_id") or DEFAULT_MODEL).strip(),
        "voice_id": (cartesia.get("voice_id") or "").strip(),
        "output_format": (cartesia.get("output_format") or DEFAULT_OUTPUT_FORMAT).strip(),
        "encoding": (cartesia.get("encoding") or DEFAULT_ENCODING).strip(),
        "sample_rate": int(cartesia.get("sample_rate") or DEFAULT_SAMPLE_RATE),
        "speed": float(cartesia.get("speed") if cartesia.get("speed") is not None else 1.0),
        "volume": float(cartesia.get("volume") if cartesia.get("volume") is not None else 1.0),
        "api_version": (cartesia.get("api_version") or DEFAULT_API_VERSION).strip(),
        "pronunciation_dict_id": (cartesia.get("pronunciation_dict_id") or "").strip(),
    }


def status(settings: dict[str, Any]) -> dict[str, Any]:
    cartesia = _settings_block(settings)
    if not cartesia["voice_id"]:
        cartesia["voice_id"] = DEFAULT_VOICE
    return {
        "provider": PROVIDER_ID,
        "label": PROVIDER_LABEL,
        "configured": bool(cartesia["api_key"] and cartesia["voice_id"]),
        "api_key_configured": bool(cartesia["api_key"]),
        "model_id": cartesia["model_id"],
        "voice_id": cartesia["voice_id"],
        "output_format": cartesia["output_format"],
        "encoding": cartesia["encoding"],
        "sample_rate": cartesia["sample_rate"],
        "speed": cartesia["speed"],
        "volume": cartesia["volume"],
        "api_version": cartesia["api_version"],
        "pronunciation_dict_id": cartesia["pronunciation_dict_id"],
    }


def _require_config(settings: dict[str, Any]) -> dict[str, Any]:
    cartesia = _settings_block(settings)
    if not cartesia["api_key"]:
        raise TTSGenerationError(
            "Cartesia API key is missing. "
            "Open Settings -> Zayn Voice and add your Cartesia API key."
        )
    if not cartesia["voice_id"]:
        raise TTSGenerationError(
            "Cartesia Voice ID is missing. "
            "Open Settings -> Zayn Voice and enter a valid Voice ID."
        )
    return cartesia


def _metadata(
    *,
    filename: str,
    output_path: Path,
    language: str,
    voice: str,
    text: str,
) -> dict[str, Any]:
    return {
        "voice_profile": "zayn",
        "tts_provider": PROVIDER_ID,
        "voice": voice,
        "language": language,
        "filename": filename,
        "audio_path": audio_store.repo_relative(output_path),
        "duration_ms": None,
        "timings": {
            "provider": PROVIDER_ID,
            "voice": voice,
            "configured_device": "cloud",
            "resolved_device": "cartesia",
            "model_class": "Sonic",
            "language": language,
            "text_chars": len(text),
            "model_load_ms": 0.0,
            "generation_ms": 0.0,
            "save_ms": 0.0,
            "total_ms": 0.0,
            "audio_duration_ms": None,
            "real_time_factor": None,
        },
    }


def _synthesize_to_file(text: str, output_path: Path, settings: dict[str, Any],
                        result: dict[str, Any]) -> None:
    cartesia = _require_config(settings)
    
    url = "https://api.cartesia.ai/tts/bytes"
    headers = {
        "X-API-Key": cartesia["api_key"],
        "Cartesia-Version": cartesia["api_version"],
        "Content-Type": "application/json",
    }
    
    # Map container to what Cartesia expects
    container = cartesia["output_format"]
    output_format = {
        "container": container,
        "sample_rate": cartesia["sample_rate"]
    }
    if container == "wav":
        output_format["encoding"] = cartesia["encoding"]

    payload = {
        "model_id": cartesia["model_id"],
        "transcript": text,
        "voice": {
            "mode": "id",
            "id": cartesia["voice_id"],
        },
        "output_format": output_format,
        "language": "en",
        "generation_config": {
            "speed": cartesia["speed"],
            "volume": cartesia["volume"]
        }
    }
    if cartesia["pronunciation_dict_id"]:
        payload["pronunciation_dict_id"] = cartesia["pronunciation_dict_id"]

    try:
        generation_started = _now_ms()
        response = requests.post(url, headers=headers, json=payload, timeout=30)
        result["timings"]["generation_ms"] = round(_now_ms() - generation_started, 2)

        if response.status_code != 200:
            error_data = {}
            try:
                error_data = response.json()
            except Exception:
                pass
            
            msg = error_data.get("message") or response.text or f"HTTP {response.status_code}"
            logger.error("Cartesia synthesis failed: %s", msg)
            
            if response.status_code == 401:
                raise TTSGenerationError("Cartesia authentication failed. Check your API key.")
            if response.status_code == 429:
                raise TTSGenerationError("Cartesia rate limit exceeded.")
            raise TTSGenerationError(f"Cartesia synthesis failed: {msg}")

        output_path.parent.mkdir(parents=True, exist_ok=True)
        with open(output_path, "wb") as f:
            f.write(response.content)
            
    except requests.exceptions.Timeout:
        raise TTSGenerationError("Cartesia synthesis timed out. Check your connection.") from None
    except requests.exceptions.RequestException as exc:
        raise TTSGenerationError(f"Cartesia network error: {str(exc)}") from exc


def generate_segment_audio(
    *,
    document_id: str,
    segment_id: str,
    text: str,
    settings: dict[str, Any],
) -> dict[str, Any]:
    text = (text or "").strip()
    if not text:
        raise TTSGenerationError("Segment has no text to speak.")
    cartesia = _settings_block(settings)
    language = detect_language(text)
    total_started = _now_ms()
    
    filename = audio_store.segment_cache_filename(
        document_id=document_id,
        segment_id=segment_id,
        text=text,
        voice_profile_id="zayn",
        provider=PROVIDER_ID,
        voice=cartesia["voice_id"],
        language=language,
        cfg_weight=cartesia["speed"],
        exaggeration=cartesia["volume"],
        output_format=cartesia["output_format"],
        pronunciation_dict_id=cartesia["pronunciation_dict_id"],
    )
    output_path = audio_store.segment_audio_path(filename)
    result = _metadata(
        filename=filename,
        output_path=output_path,
        language=language,
        voice=cartesia["voice_id"],
        text=text,
    )

    if output_path.exists():
        result["cached"] = True
        result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
        return result

    _synthesize_to_file(text, output_path, settings, result)
    result["cached"] = False
    result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
    return result


def generate_benchmark_audio(
    *,
    text: str,
    language: str | None,
    settings: dict[str, Any],
    voice: str | None = None,
) -> dict[str, Any]:
    text = (text or "").strip()
    if not text:
        raise TTSGenerationError("Benchmark text cannot be empty.")
    cartesia = _settings_block(settings)
    if voice:
        cartesia["voice_id"] = voice
        
    route = language or detect_language(text)
    total_started = _now_ms()
    
    filename = audio_store.benchmark_cache_filename(
        text=text,
        voice_profile_id="zayn",
        provider=PROVIDER_ID,
        voice=cartesia["voice_id"],
        language=route,
        cfg_weight=cartesia["speed"],
        exaggeration=cartesia["volume"],
        output_format=cartesia["output_format"],
        pronunciation_dict_id=cartesia["pronunciation_dict_id"],
    )
    output_path = audio_store.benchmark_audio_path(filename)
    result = _metadata(
        filename=filename,
        output_path=output_path,
        language=route,
        voice=cartesia["voice_id"],
        text=text,
    )

    if output_path.exists():
        result["cached"] = True
        result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
        return result

    _synthesize_to_file(text, output_path, settings, result)
    result["cached"] = False
    result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
    return result


def generate_message_audio(
    *,
    conversation_id: str,
    message_id: str,
    text: str,
    settings: dict[str, Any],
) -> dict[str, Any]:
    text = (text or "").strip()
    if not text:
        raise TTSGenerationError("Assistant message has no text to speak.")
    cartesia = _settings_block(settings)
    language = detect_language(text)
    total_started = _now_ms()
    
    filename = audio_store.message_cache_filename(
        conversation_id=conversation_id,
        message_id=message_id,
        text=text,
        voice_profile_id="zayn",
        provider=PROVIDER_ID,
        voice=cartesia["voice_id"],
        language=language,
        cfg_weight=cartesia["speed"],
        exaggeration=cartesia["volume"],
        output_format=cartesia["output_format"],
        pronunciation_dict_id=cartesia["pronunciation_dict_id"],
    )
    output_path = audio_store.message_audio_path(filename)
    result = _metadata(
        filename=filename,
        output_path=output_path,
        language=language,
        voice=cartesia["voice_id"],
        text=text,
    )

    if output_path.exists():
        result["cached"] = True
        result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
        return result

    _synthesize_to_file(text, output_path, settings, result)
    result["cached"] = False
    result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
    return result
