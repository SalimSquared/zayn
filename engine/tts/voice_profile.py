"""Zayn voice-profile discovery and initialization.

The production app writes runtime data to macOS Application Support via
``ZAYN_DATA_DIR``. Development usually uses ``repo/data``. This module keeps
the built-in Zayn profile usable in both places without committing reference
audio clips.
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path

from engine.paths import DATA_DIR, REPO_ROOT

VOICE_PROFILE_ID = "zayn"
PROFILE_RELATIVE_DIR = Path("voice_prompts") / "profiles" / VOICE_PROFILE_ID
PROFILE_FILENAME = "profile.json"
ENGLISH_REFERENCE_FILENAME = "zayn_en_reference.wav"
ARABIC_REFERENCE_FILENAME = "zayn_ar_reference.wav"

DEFAULT_ZAYN_PROFILE = {
    "id": "zayn",
    "name": "Zayn",
    "description": "Warm Islamic audiobook narrator profile",
    "english_reference": ENGLISH_REFERENCE_FILENAME,
    "arabic_reference": ARABIC_REFERENCE_FILENAME,
    "defaults": {
        "english": {
            "exaggeration": 0.5,
            "cfg_weight": 0.5,
        },
        "arabic": {
            "exaggeration": 0.5,
            "cfg_weight": 0.0,
        },
        "mixed": {
            "english_exaggeration": 0.5,
            "english_cfg_weight": 0.5,
            "arabic_exaggeration": 0.5,
            "arabic_cfg_weight": 0.0,
        },
    },
    "notes": (
        "Arabic default is based on diagnostic B: "
        "ChatterboxMultilingualTTS + language_id='ar' + Arabic reference + "
        "cfg_weight=0.0."
    ),
}


def runtime_profile_dir() -> Path:
    """The writable profile directory used by the running backend."""
    return DATA_DIR / PROFILE_RELATIVE_DIR


def runtime_profile_path() -> Path:
    """The writable profile JSON path used by the running backend."""
    return runtime_profile_dir() / PROFILE_FILENAME


def _candidate_profile_dirs() -> list[Path]:
    """Potential places a bundled/dev Zayn profile may already exist."""
    candidates = [
        DATA_DIR / PROFILE_RELATIVE_DIR,
        REPO_ROOT / "data" / PROFILE_RELATIVE_DIR,
        REPO_ROOT / PROFILE_RELATIVE_DIR,
        REPO_ROOT / "voice_prompts" / "profiles" / VOICE_PROFILE_ID,
    ]

    result: list[Path] = []
    seen: set[Path] = set()
    for candidate in candidates:
        resolved = candidate.resolve()
        if resolved in seen:
            continue
        seen.add(resolved)
        result.append(candidate)
    return result


def _copy_if_present(source: Path, dest: Path) -> bool:
    """Copy ``source`` to ``dest`` if it exists and ``dest`` does not."""
    if dest.exists() or not source.is_file():
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, dest)
    return True


def ensure_zayn_profile() -> dict:
    """Ensure profile JSON exists and migrate local reference WAVs if found."""
    profile_dir = runtime_profile_dir()
    profile_path = runtime_profile_path()
    profile_dir.mkdir(parents=True, exist_ok=True)

    if not profile_path.exists():
        for candidate_dir in _candidate_profile_dirs():
            if candidate_dir.resolve() == profile_dir.resolve():
                continue
            if _copy_if_present(candidate_dir / PROFILE_FILENAME, profile_path):
                break
        else:
            profile_path.write_text(
                json.dumps(DEFAULT_ZAYN_PROFILE, indent=2, ensure_ascii=False),
                encoding="utf-8",
            )

    # Reference clips are not source assets, but if the user's dev repo has
    # them, migrate them to the runtime profile folder for production.
    for filename in (ENGLISH_REFERENCE_FILENAME, ARABIC_REFERENCE_FILENAME):
        dest = profile_dir / filename
        for candidate_dir in _candidate_profile_dirs():
            if candidate_dir.resolve() == profile_dir.resolve():
                continue
            if _copy_if_present(candidate_dir / filename, dest):
                break

    return json.loads(profile_path.read_text(encoding="utf-8"))


def zayn_profile_status() -> dict:
    """Return setup status for the Zayn voice profile."""
    profile = ensure_zayn_profile()
    profile_dir = runtime_profile_dir()
    english_name = profile.get("english_reference", ENGLISH_REFERENCE_FILENAME)
    arabic_name = profile.get("arabic_reference", ARABIC_REFERENCE_FILENAME)
    english_path = profile_dir / english_name
    arabic_path = profile_dir / arabic_name
    english_exists = english_path.is_file()
    arabic_exists = arabic_path.is_file()

    return {
        "profile_id": VOICE_PROFILE_ID,
        "profile_json_exists": runtime_profile_path().is_file(),
        "english_reference_exists": english_exists,
        "arabic_reference_exists": arabic_exists,
        "profile_dir": str(profile_dir),
        "expected_english_reference": str(english_path),
        "expected_arabic_reference": str(arabic_path),
        "ready_for_english": english_exists,
        "ready_for_arabic": arabic_exists,
    }


def missing_reference_message(language: str, path: Path) -> str:
    """Readable setup instructions for a missing Zayn reference WAV."""
    label = "Arabic" if language == "ar" else "English"
    duration = "8-15" if language == "ar" else "10-15"
    return (
        f"Missing Zayn {label} reference:\n"
        f"Place a clean {duration} second WAV here:\n"
        f"{path}"
    )
