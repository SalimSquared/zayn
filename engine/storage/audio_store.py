"""Local audio cache storage for KalamReader segment TTS.

Owns where generated segment audio lives on disk and how cache filenames are
derived. Audio is cached per segment, per text, per voice/settings — never one
big file for a whole document.
"""

from __future__ import annotations

import hashlib
from pathlib import Path

# engine/storage/audio_store.py -> parents[2] = repo root
REPO_ROOT = Path(__file__).parents[2]
AUDIO_CACHE_DIR = REPO_ROOT / "data" / "audio_cache"
SEGMENTS_DIR = AUDIO_CACHE_DIR / "segments"


def ensure_dir() -> None:
    """Create the segment audio cache directory if it does not exist."""
    SEGMENTS_DIR.mkdir(parents=True, exist_ok=True)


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
) -> str:
    """Build a deterministic cache filename for a segment's audio.

    The hash covers the spoken text and every setting that changes the audio,
    so identical text + settings always resolve to the same cached file, and
    any change invalidates it.
    """
    key = (f"{text}|{voice_profile_id}|{language}"
           f"|{cfg_weight}|{exaggeration}")
    text_hash = hashlib.sha256(key.encode("utf-8")).hexdigest()[:16]
    return (f"{document_id}__{segment_id}__{voice_profile_id}"
            f"__{language}__{text_hash}.wav")


def segment_audio_path(filename: str) -> Path:
    """Absolute path for a segment audio file inside the cache."""
    return SEGMENTS_DIR / filename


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
