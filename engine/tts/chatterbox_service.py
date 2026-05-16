"""Chatterbox segment TTS service for KalamReader.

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
import re
import threading
from pathlib import Path

from engine.storage import audio_store

logger = logging.getLogger("kalamreader.tts")

# Serializes Chatterbox model loading + generation. Cache hits never take it.
_generation_lock = threading.Lock()

# engine/tts/chatterbox_service.py -> parents[2] = repo root
REPO_ROOT = Path(__file__).parents[2]
ZAYN_PROFILE_DIR = REPO_ROOT / "data" / "voice_prompts" / "profiles" / "zayn"
ZAYN_PROFILE_PATH = ZAYN_PROFILE_DIR / "profile.json"

VOICE_PROFILE_ID = "zayn"

# Arabic-script Unicode ranges (same set used by the PyMuPDF parser).
_ARABIC_RE = re.compile("[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]")
_LATIN_RE = re.compile("[A-Za-z]")

# Lazily loaded Chatterbox models, keyed by language route ("en" / "ar").
_models: dict[str, object] = {}


class MissingVoiceReferenceError(Exception):
    """Raised when a required Zayn reference clip is not present on disk."""


class TTSGenerationError(Exception):
    """Raised when Chatterbox audio generation fails."""


def load_zayn_profile() -> dict:
    """Load the Zayn voice profile JSON."""
    if not ZAYN_PROFILE_PATH.exists():
        raise TTSGenerationError(
            f"Zayn voice profile not found: {ZAYN_PROFILE_PATH}")
    return json.loads(ZAYN_PROFILE_PATH.read_text(encoding="utf-8"))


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
        "reference": ZAYN_PROFILE_DIR / ref_name,
        "exaggeration": float(block.get("exaggeration", 0.5)),
        "cfg_weight": float(block.get("cfg_weight", default_cfg)),
    }


def _get_model(language: str):
    """Lazily load and cache the Chatterbox model for a language route."""
    if language not in _models:
        if language == "ar":
            from chatterbox.mtl_tts import ChatterboxMultilingualTTS
            logger.info("Loading ChatterboxMultilingualTTS on CPU "
                        "(first use may download weights)...")
            _models["ar"] = ChatterboxMultilingualTTS.from_pretrained(
                device="cpu")
        else:
            from chatterbox.tts import ChatterboxTTS
            logger.info("Loading ChatterboxTTS on CPU "
                        "(first use may download weights)...")
            _models["en"] = ChatterboxTTS.from_pretrained(device="cpu")
        logger.info("Model for route '%s' loaded.", language)
    return _models[language]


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
    model_class = (
        "ChatterboxMultilingualTTS" if language == "ar" else "ChatterboxTTS")

    filename = audio_store.segment_cache_filename(
        document_id=document_id,
        segment_id=segment_id,
        text=text,
        voice_profile_id=VOICE_PROFILE_ID,
        language=language,
        cfg_weight=voice["cfg_weight"],
        exaggeration=voice["exaggeration"],
    )
    output_path = audio_store.segment_audio_path(filename)

    result = {
        "voice_profile": VOICE_PROFILE_ID,
        "language": language,
        "filename": filename,
        "audio_path": audio_store.repo_relative(output_path),
        "cfg_weight": voice["cfg_weight"],
        "exaggeration": voice["exaggeration"],
        "duration_ms": None,
    }

    # --- cache hit ---
    if output_path.exists():
        result["cached"] = True
        logger.info(
            "segment TTS cache hit | doc=%s seg=%s route=%s model=%s "
            "cfg=%s exag=%s out=%s",
            document_id, segment_id, language, model_class,
            voice["cfg_weight"], voice["exaggeration"], result["audio_path"])
        return result

    # --- need the reference clip to generate ---
    reference: Path = voice["reference"]
    if not reference.exists():
        raise MissingVoiceReferenceError(
            f"Missing Zayn {language} voice reference clip. "
            f"Place the WAV file here: {audio_store.repo_relative(reference)}")

    # --- generate ---
    # Serialized: Chatterbox model loading and generation are not thread-safe,
    # and preloading means concurrent requests are expected. Cache hits above
    # never reach this lock, so an already-cached segment is always instant.
    with _generation_lock:
        # A concurrent request may have produced this exact file while we
        # waited for the lock — re-check before regenerating.
        if output_path.exists():
            result["cached"] = True
            logger.info(
                "segment TTS cache hit after lock | doc=%s seg=%s route=%s "
                "model=%s out=%s",
                document_id, segment_id, language, model_class,
                result["audio_path"])
            return result

        try:
            import torchaudio

            model = _get_model(language)
            if language == "ar":
                wav = model.generate(
                    text,
                    language_id="ar",
                    audio_prompt_path=str(reference),
                    exaggeration=voice["exaggeration"],
                    cfg_weight=voice["cfg_weight"],
                )
            else:
                wav = model.generate(
                    text,
                    audio_prompt_path=str(reference),
                    exaggeration=voice["exaggeration"],
                    cfg_weight=voice["cfg_weight"],
                )
            if wav.dim() == 1:
                wav = wav.unsqueeze(0)
            audio_store.ensure_dir()
            torchaudio.save(str(output_path), wav, model.sr)
            result["duration_ms"] = round(wav.shape[-1] / model.sr * 1000)
        except Exception as exc:  # noqa: BLE001 - report cleanly, log detail
            logger.exception(
                "segment TTS generation failed | doc=%s seg=%s route=%s",
                document_id, segment_id, language)
            raise TTSGenerationError(
                f"Audio generation failed ({type(exc).__name__}).") from exc

    result["cached"] = False
    logger.info(
        "segment TTS generated | doc=%s seg=%s route=%s model=%s ref=%s "
        "cfg=%s exag=%s out=%s duration_ms=%s",
        document_id, segment_id, language, model_class,
        audio_store.repo_relative(reference), voice["cfg_weight"],
        voice["exaggeration"], result["audio_path"], result["duration_ms"])
    return result
