"""Local audio cache storage for Zayn segment TTS.

Owns where generated segment audio lives on disk and how cache filenames are
derived. Audio is cached per segment, per text, per voice/settings — never one
big file for a whole document.
"""

from __future__ import annotations

import hashlib
import re
from pathlib import Path
from engine.paths import REPO_ROOT, DATA_DIR

AUDIO_CACHE_DIR = DATA_DIR / "audio_cache"
SEGMENTS_DIR = AUDIO_CACHE_DIR / "segments"
BENCHMARKS_DIR = AUDIO_CACHE_DIR / "benchmarks"
MESSAGES_DIR = AUDIO_CACHE_DIR / "messages"


def _safe_filename_part(value: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "-", value.strip())
    return cleaned.strip(".-") or "default"


def _extension_for_format(output_format: str) -> str:
    fmt = output_format.lower()
    if "mp3" in fmt:
        return "mp3"
    return "wav"


def ensure_dir() -> None:
    """Create the segment audio cache directory if it does not exist."""
    SEGMENTS_DIR.mkdir(parents=True, exist_ok=True)


def ensure_benchmark_dir() -> None:
    """Create the benchmark audio cache directory if it does not exist."""
    BENCHMARKS_DIR.mkdir(parents=True, exist_ok=True)


def ensure_message_dir() -> None:
    """Create the assistant-message audio cache directory if it does not exist."""
    MESSAGES_DIR.mkdir(parents=True, exist_ok=True)


def repo_relative(path: str | Path) -> str:
    """Return ``path`` relative to the repo root when possible."""
    try:
        return str(Path(path).resolve().relative_to(REPO_ROOT.resolve()))
    except ValueError:
        return str(path)


def segment_cache_filename(
    *,
    document_id: str,
    segment_id: str,
    text: str,
    voice_profile_id: str,
    language: str,
    cfg_weight: float,
    exaggeration: float,
    provider: str = "chatterbox",
    voice: str | None = None,
    output_format: str = "wav",
    pronunciation_dict_id: str = "",
) -> str:
    """Build a deterministic cache filename for a segment's audio.

    The hash covers the spoken text and every setting that changes the audio,
    so identical text + settings always resolve to the same cached file, and
    any change invalidates it.
    """
    voice_id = voice or voice_profile_id
    key = (f"{text}|{provider}|{voice_id}|{voice_profile_id}|{language}"
           f"|{cfg_weight}|{exaggeration}|{output_format}|{pronunciation_dict_id}")
    text_hash = hashlib.sha256(key.encode("utf-8")).hexdigest()[:16]
    ext = _extension_for_format(output_format)
    return (
        f"{_safe_filename_part(document_id)}"
        f"__{_safe_filename_part(segment_id)}"
        f"__{_safe_filename_part(provider)}"
        f"__{_safe_filename_part(voice_id)}"
        f"__{_safe_filename_part(language)}"
        f"__{text_hash}.{ext}"
    )


def segment_audio_path(filename: str) -> Path:
    """Absolute path for a segment audio file inside the cache."""
    return SEGMENTS_DIR / filename


def benchmark_cache_filename(
    *,
    text: str,
    voice_profile_id: str,
    language: str,
    cfg_weight: float,
    exaggeration: float,
    provider: str = "chatterbox",
    voice: str | None = None,
    output_format: str = "wav",
    pronunciation_dict_id: str = "",
) -> str:
    """Build a deterministic cache filename for a short diagnostic benchmark."""
    voice_id = voice or voice_profile_id
    key = (f"{text}|{provider}|{voice_id}|{voice_profile_id}|{language}"
           f"|{cfg_weight}|{exaggeration}|{output_format}|{pronunciation_dict_id}")
    text_hash = hashlib.sha256(key.encode("utf-8")).hexdigest()[:16]
    ext = _extension_for_format(output_format)
    return (
        f"benchmark__{_safe_filename_part(provider)}"
        f"__{_safe_filename_part(voice_id)}"
        f"__{_safe_filename_part(language)}"
        f"__{text_hash}.{ext}"
    )


def benchmark_audio_path(filename: str) -> Path:
    """Absolute path for a benchmark audio file inside the cache."""
    return BENCHMARKS_DIR / filename


def message_cache_filename(
    *,
    conversation_id: str,
    message_id: str,
    text: str,
    voice_profile_id: str,
    language: str,
    cfg_weight: float,
    exaggeration: float,
    provider: str = "azure_speech",
    voice: str | None = None,
    output_format: str = "wav",
    pronunciation_dict_id: str = "",
) -> str:
    """Build a deterministic cache filename for assistant message audio."""
    voice_id = voice or voice_profile_id
    key = (f"{text}|{provider}|{voice_id}|{voice_profile_id}|{language}"
           f"|{cfg_weight}|{exaggeration}|{output_format}|{pronunciation_dict_id}")
    text_hash = hashlib.sha256(key.encode("utf-8")).hexdigest()[:16]
    ext = _extension_for_format(output_format)
    return (
        f"{_safe_filename_part(conversation_id)}"
        f"__{_safe_filename_part(message_id)}"
        f"__{_safe_filename_part(provider)}"
        f"__{_safe_filename_part(voice_id)}"
        f"__{_safe_filename_part(language)}"
        f"__{text_hash}.{ext}"
    )


def message_audio_path(filename: str) -> Path:
    """Absolute path for an assistant-message audio file inside the cache."""
    return MESSAGES_DIR / filename


def resolve_segment_file(filename: str) -> Path | None:
    """Safely resolve a requested audio filename for serving.

    Returns the file path only if ``filename`` is a bare filename that resolves
    to an existing file inside the segments directory. Returns None otherwise —
    this is the path-traversal guard for the audio endpoint.
    """
    # Reject anything that is not a plain filename (no slashes, no "..").
    if not filename or filename != Path(filename).name:
        return None
    candidate = (SEGMENTS_DIR / filename).resolve()
    segments_root = SEGMENTS_DIR.resolve()
    if candidate.parent != segments_root:
        return None
    if not candidate.is_file():
        return None
    return candidate


def resolve_benchmark_file(filename: str) -> Path | None:
    """Safely resolve a requested benchmark WAV for serving."""
    if not filename or filename != Path(filename).name:
        return None
    candidate = (BENCHMARKS_DIR / filename).resolve()
    benchmarks_root = BENCHMARKS_DIR.resolve()
    if candidate.parent != benchmarks_root:
        return None
    if not candidate.is_file():
        return None
    return candidate


def resolve_message_file(filename: str) -> Path | None:
    """Safely resolve a requested assistant-message WAV for serving."""
    if not filename or filename != Path(filename).name:
        return None
    candidate = (MESSAGES_DIR / filename).resolve()
    messages_root = MESSAGES_DIR.resolve()
    if candidate.parent != messages_root:
        return None
    if not candidate.is_file():
        return None
    return candidate
