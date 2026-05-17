"""Chatterbox segment TTS service for Zayn.

Generates Zayn audio for a single document segment, one segment at a time, and
caches the result on disk. It never sends a whole document or book to TTS.

Model routing (proven in the Voice Lab — see engine/tts/chatterbox_voice_lab.py):
  - English / Latin-script text -> chatterbox.tts.ChatterboxTTS
  - Arabic-script text          -> chatterbox.mtl_tts.ChatterboxMultilingualTTS
                                   with language_id="ar"

Models are heavy, so they are loaded lazily and cached for the process.
"""

from __future__ import annotations

import json
import logging
import os
import re
import threading
import time
from pathlib import Path

from engine.paths import get_zayn_data_dir
from engine.storage import audio_store
from engine.tts.voice_profile import (
    VOICE_PROFILE_ID,
    ensure_zayn_profile,
    missing_reference_message,
    runtime_profile_dir,
    zayn_profile_status,
)

logger = logging.getLogger("zayn.tts")

# Serializes Chatterbox model loading + generation. Cache hits never take it.
_generation_lock = threading.Lock()

# Arabic-script Unicode ranges (same set used by the PyMuPDF parser).
_ARABIC_RE = re.compile("[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]")
_LATIN_RE = re.compile("[A-Za-z]")

# Lazily loaded Chatterbox models, keyed by language route ("en" / "ar").
_models: dict[str, object] = {}
_model_devices: dict[str, str] = {}

VALID_TTS_DEVICES = {"auto", "cpu", "mps", "cuda"}


class MissingVoiceReferenceError(Exception):
    """Raised when a required Zayn reference clip is not present on disk."""


class TTSGenerationError(Exception):
    """Raised when Chatterbox audio generation fails."""


def _now_ms() -> float:
    return time.perf_counter() * 1000


def configured_device() -> str:
    """Return the requested TTS device setting."""
    value = os.environ.get("ZAYN_TTS_DEVICE", "auto").strip().lower()
    if value not in VALID_TTS_DEVICES:
        logger.warning(
            "Invalid ZAYN_TTS_DEVICE=%r; using auto. Valid values: %s",
            value,
            ", ".join(sorted(VALID_TTS_DEVICES)),
        )
        return "auto"
    return value


def resolve_device(configured: str | None = None) -> str:
    """Resolve auto/cpu/mps/cuda to a concrete torch device string."""
    requested = configured or configured_device()
    if requested != "auto":
        return requested
    try:
        import torch

        if torch.cuda.is_available():
            return "cuda"
        if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
            return "mps"
    except Exception as exc:  # noqa: BLE001 - diagnostics should never fail TTS
        logger.warning("Could not inspect torch devices; using CPU (%s).", exc)
    return "cpu"


def load_zayn_profile() -> dict:
    """Load or initialize the Zayn voice profile JSON."""
    try:
        return ensure_zayn_profile()
    except json.JSONDecodeError as exc:
        raise TTSGenerationError(
            f"Zayn voice profile is not valid JSON: {exc}") from exc


def detect_language(text: str) -> str:
    """Route a segment to 'ar' or 'en' by majority script.

    TODO: mixed-language segments should later be split into language spans —
    English spans routed to ChatterboxTTS, Arabic spans routed to
    ChatterboxMultilingualTTS with language_id="ar". For now, when a segment
    mixes scripts we pick the majority script and route the whole segment once.
    """
    arabic = len(_ARABIC_RE.findall(text))
    latin = len(_LATIN_RE.findall(text))
    if arabic > 0 and arabic >= latin:
        return "ar"
    return "en"


def _resolve_voice(profile: dict, language: str) -> dict:
    """Resolve the reference clip and per-language settings for a route."""
    defaults = profile.get("defaults", {})
    if language == "ar":
        block = defaults.get("arabic", {})
        ref_name = profile.get("arabic_reference", "zayn_ar_reference.wav")
        default_cfg = 0.0
    else:
        block = defaults.get("english", {})
        ref_name = profile.get("english_reference", "zayn_en_reference.wav")
        default_cfg = 0.5
    return {
        "reference": runtime_profile_dir() / ref_name,
        "exaggeration": float(block.get("exaggeration", 0.5)),
        "cfg_weight": float(block.get("cfg_weight", default_cfg)),
    }


def _model_class_name(language: str) -> str:
    return "ChatterboxMultilingualTTS" if language == "ar" else "ChatterboxTTS"


def _load_model(language: str, device: str):
    if language == "ar":
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS

        logger.info(
            "Loading ChatterboxMultilingualTTS on %s "
            "(first use may download weights)...",
            device,
        )
        return ChatterboxMultilingualTTS.from_pretrained(device=device)

    from chatterbox.tts import ChatterboxTTS

    logger.info(
        "Loading ChatterboxTTS on %s (first use may download weights)...",
        device,
    )
    return ChatterboxTTS.from_pretrained(device=device)


def _get_model(language: str, requested_device: str) -> tuple[object, float, str]:
    """Lazily load and cache the Chatterbox model for a language route."""
    if language in _models:
        return _models[language], 0.0, _model_devices.get(language, "unknown")

    load_started = _now_ms()
    try:
        _models[language] = _load_model(language, requested_device)
        _model_devices[language] = requested_device
    except Exception as exc:
        if requested_device == "cpu":
            raise
        logger.warning(
            "Loading %s on %s failed (%s); falling back to CPU.",
            _model_class_name(language),
            requested_device,
            exc,
        )
        load_started = _now_ms()
        _models[language] = _load_model(language, "cpu")
        _model_devices[language] = "cpu"

    load_ms = round(_now_ms() - load_started, 2)
    logger.info(
        "Model for route '%s' loaded on %s in %.2f ms.",
        language,
        _model_devices[language],
        load_ms,
    )
    return _models[language], load_ms, _model_devices[language]


def _generate_wav(model: object, language: str, text: str, reference: Path,
                  voice: dict):
    if language == "ar":
        return model.generate(
            text,
            language_id="ar",
            audio_prompt_path=str(reference),
            exaggeration=voice["exaggeration"],
            cfg_weight=voice["cfg_weight"],
        )
    return model.generate(
        text,
        audio_prompt_path=str(reference),
        exaggeration=voice["exaggeration"],
        cfg_weight=voice["cfg_weight"],
    )


def tts_status() -> dict:
    """Return TTS device, model, and voice-profile readiness diagnostics."""
    configured = configured_device()
    resolved = resolve_device(configured)
    profile = zayn_profile_status()
    return {
        "configured_device": configured,
        "resolved_device": resolved,
        "english_model_loaded": "en" in _models,
        "arabic_model_loaded": "ar" in _models,
        "loaded_model_devices": dict(_model_devices),
        "tts_provider": "chatterbox",
        "provider_label": "Experimental Local Chatterbox",
        "voice": VOICE_PROFILE_ID,
        "voice_profile_ready": (
            profile["ready_for_english"] and profile["ready_for_arabic"]
        ),
        "data_dir": str(get_zayn_data_dir()),
        "voice_profile": profile,
    }


def _result_metadata(
    *,
    filename: str,
    output_path: Path,
    language: str,
    voice: dict,
    configured: str,
    resolved: str,
    model_class: str,
    text: str,
) -> dict:
    return {
        "voice_profile": VOICE_PROFILE_ID,
        "tts_provider": "chatterbox",
        "voice": VOICE_PROFILE_ID,
        "language": language,
        "filename": filename,
        "audio_path": audio_store.repo_relative(output_path),
        "cfg_weight": voice["cfg_weight"],
        "exaggeration": voice["exaggeration"],
        "duration_ms": None,
        "timings": {
            "configured_device": configured,
            "resolved_device": resolved,
            "provider": "chatterbox",
            "voice": VOICE_PROFILE_ID,
            "model_class": model_class,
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


def _complete_real_time_factor(result: dict) -> None:
    audio_duration_ms = result["timings"]["audio_duration_ms"]
    if audio_duration_ms:
        result["timings"]["real_time_factor"] = round(
            result["timings"]["total_ms"] / audio_duration_ms, 2)


def generate_segment_audio(
    document_id: str, segment_id: str, text: str,
) -> dict:
    """Generate (or reuse cached) Zayn audio for one segment's text.

    Returns a metadata dict. Raises MissingVoiceReferenceError if the needed
    reference clip is absent, or TTSGenerationError on generation failure.
    """
    text = (text or "").strip()
    if not text:
        raise TTSGenerationError("Segment has no text to speak.")

    profile = load_zayn_profile()
    language = detect_language(text)
    voice = _resolve_voice(profile, language)
    model_class = _model_class_name(language)
    configured = configured_device()
    resolved = resolve_device(configured)
    total_started = _now_ms()

    filename = audio_store.segment_cache_filename(
        document_id=document_id,
        segment_id=segment_id,
        text=text,
        voice_profile_id=VOICE_PROFILE_ID,
        provider="chatterbox",
        voice=VOICE_PROFILE_ID,
        language=language,
        cfg_weight=voice["cfg_weight"],
        exaggeration=voice["exaggeration"],
    )
    output_path = audio_store.segment_audio_path(filename)

    result = _result_metadata(
        filename=filename,
        output_path=output_path,
        language=language,
        voice=voice,
        configured=configured,
        resolved=resolved,
        model_class=model_class,
        text=text,
    )

    # --- cache hit ---
    if output_path.exists():
        result["cached"] = True
        result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
        logger.info(
            "segment TTS cache hit | doc=%s seg=%s route=%s model=%s "
            "device=%s cfg=%s exag=%s out=%s total_ms=%s",
            document_id, segment_id, language, model_class,
            result["timings"]["resolved_device"],
            voice["cfg_weight"], voice["exaggeration"], result["audio_path"],
            result["timings"]["total_ms"])
        return result

    # --- need the reference clip to generate ---
    reference: Path = voice["reference"]
    if not reference.exists():
        raise MissingVoiceReferenceError(
            missing_reference_message(language, reference))

    # --- generate ---
    # Serialized: Chatterbox model loading and generation are not thread-safe,
    # and preloading means concurrent requests are expected. Cache hits above
    # never reach this lock, so an already-cached segment is always instant.
    with _generation_lock:
        # A concurrent request may have produced this exact file while we
        # waited for the lock — re-check before regenerating.
        if output_path.exists():
            result["cached"] = True
            result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
            logger.info(
                "segment TTS cache hit after lock | doc=%s seg=%s route=%s "
                "model=%s device=%s out=%s total_ms=%s",
                document_id, segment_id, language, model_class,
                result["timings"]["resolved_device"], result["audio_path"],
                result["timings"]["total_ms"])
            return result

        try:
            import torchaudio

            model, load_ms, model_device = _get_model(language, resolved)
            result["timings"]["model_load_ms"] = load_ms
            result["timings"]["resolved_device"] = model_device
            generation_started = _now_ms()
            try:
                wav = _generate_wav(model, language, text, reference, voice)
            except Exception as exc:
                if model_device == "cpu":
                    raise
                logger.warning(
                    "Generation on %s failed (%s); retrying %s on CPU.",
                    model_device,
                    exc,
                    model_class,
                )
                _models.pop(language, None)
                _model_devices.pop(language, None)
                model, fallback_load_ms, model_device = _get_model(
                    language, "cpu")
                result["timings"]["model_load_ms"] += fallback_load_ms
                result["timings"]["resolved_device"] = model_device
                generation_started = _now_ms()
                wav = _generate_wav(model, language, text, reference, voice)
            result["timings"]["generation_ms"] = round(
                _now_ms() - generation_started, 2)
            if wav.dim() == 1:
                wav = wav.unsqueeze(0)
            audio_store.ensure_dir()
            save_started = _now_ms()
            torchaudio.save(str(output_path), wav, model.sr)
            result["timings"]["save_ms"] = round(_now_ms() - save_started, 2)
            result["duration_ms"] = round(wav.shape[-1] / model.sr * 1000)
            result["timings"]["audio_duration_ms"] = result["duration_ms"]
        except Exception as exc:  # noqa: BLE001 - report cleanly, log detail
            logger.exception(
                "segment TTS generation failed | doc=%s seg=%s route=%s",
                document_id, segment_id, language)
            raise TTSGenerationError(
                f"Audio generation failed ({type(exc).__name__}).") from exc

    result["cached"] = False
    result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
    _complete_real_time_factor(result)
    logger.info(
        "segment TTS generated | doc=%s seg=%s route=%s model=%s device=%s "
        "chars=%s ref=%s cfg=%s exag=%s out=%s duration_ms=%s timings=%s",
        document_id, segment_id, language, model_class,
        result["timings"]["resolved_device"], result["timings"]["text_chars"],
        audio_store.repo_relative(reference), voice["cfg_weight"],
        voice["exaggeration"], result["audio_path"], result["duration_ms"],
        result["timings"])
    return result


def generate_benchmark_audio(text: str, language: str | None = "en") -> dict:
    """Generate or reuse a short Zayn benchmark clip with normal diagnostics."""
    text = (text or "").strip()
    if not text:
        raise TTSGenerationError("Benchmark text cannot be empty.")
    if language not in {"en", "ar", None}:
        raise TTSGenerationError("Benchmark language must be 'en' or 'ar'.")

    profile = load_zayn_profile()
    route = language or detect_language(text)
    voice = _resolve_voice(profile, route)
    model_class = _model_class_name(route)
    configured = configured_device()
    resolved = resolve_device(configured)
    total_started = _now_ms()

    filename = audio_store.benchmark_cache_filename(
        text=text,
        voice_profile_id=VOICE_PROFILE_ID,
        provider="chatterbox",
        voice=VOICE_PROFILE_ID,
        language=route,
        cfg_weight=voice["cfg_weight"],
        exaggeration=voice["exaggeration"],
    )
    output_path = audio_store.benchmark_audio_path(filename)
    result = _result_metadata(
        filename=filename,
        output_path=output_path,
        language=route,
        voice=voice,
        configured=configured,
        resolved=resolved,
        model_class=model_class,
        text=text,
    )

    if output_path.exists():
        result["cached"] = True
        result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
        logger.info(
            "benchmark TTS cache hit | route=%s model=%s device=%s out=%s "
            "total_ms=%s",
            route, model_class, result["timings"]["resolved_device"],
            result["audio_path"], result["timings"]["total_ms"])
        return result

    reference: Path = voice["reference"]
    if not reference.exists():
        raise MissingVoiceReferenceError(
            missing_reference_message(route, reference))

    with _generation_lock:
        if output_path.exists():
            result["cached"] = True
            result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
            return result

        try:
            import torchaudio

            model, load_ms, model_device = _get_model(route, resolved)
            result["timings"]["model_load_ms"] = load_ms
            result["timings"]["resolved_device"] = model_device
            generation_started = _now_ms()
            try:
                wav = _generate_wav(model, route, text, reference, voice)
            except Exception as exc:
                if model_device == "cpu":
                    raise
                logger.warning(
                    "Benchmark generation on %s failed (%s); retrying CPU.",
                    model_device,
                    exc,
                )
                _models.pop(route, None)
                _model_devices.pop(route, None)
                model, fallback_load_ms, model_device = _get_model(
                    route, "cpu")
                result["timings"]["model_load_ms"] += fallback_load_ms
                result["timings"]["resolved_device"] = model_device
                generation_started = _now_ms()
                wav = _generate_wav(model, route, text, reference, voice)
            result["timings"]["generation_ms"] = round(
                _now_ms() - generation_started, 2)
            if wav.dim() == 1:
                wav = wav.unsqueeze(0)
            audio_store.ensure_benchmark_dir()
            save_started = _now_ms()
            torchaudio.save(str(output_path), wav, model.sr)
            result["timings"]["save_ms"] = round(_now_ms() - save_started, 2)
            result["duration_ms"] = round(wav.shape[-1] / model.sr * 1000)
            result["timings"]["audio_duration_ms"] = result["duration_ms"]
        except Exception as exc:  # noqa: BLE001 - report cleanly, log detail
            logger.exception("benchmark TTS generation failed | route=%s",
                             route)
            raise TTSGenerationError(
                f"Benchmark audio generation failed ({type(exc).__name__})."
            ) from exc

    result["cached"] = False
    result["timings"]["total_ms"] = round(_now_ms() - total_started, 2)
    _complete_real_time_factor(result)
    logger.info(
        "benchmark TTS generated | route=%s model=%s device=%s chars=%s "
        "duration_ms=%s timings=%s",
        route, model_class, result["timings"]["resolved_device"],
        result["timings"]["text_chars"], result["duration_ms"],
        result["timings"])
    return result
