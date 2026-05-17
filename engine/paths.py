"""Centralized path definitions for Zayn."""

import os
from pathlib import Path

# Repo root: engine/paths.py -> parents[1]
REPO_ROOT = Path(__file__).parents[1]


def get_zayn_data_dir() -> Path:
    """Return Zayn's canonical writable data directory.

    Precedence:
      1. ``ZAYN_DATA_DIR`` when explicitly set.
      2. macOS Application Support.

    The runtime data root must never be inferred from the current working
    directory, current executable, Tauri resource directory, or build output.
    """
    env_data_dir = os.environ.get("ZAYN_DATA_DIR")
    if env_data_dir and env_data_dir.strip():
        data_dir = Path(env_data_dir).expanduser().resolve()
    else:
        data_dir = (
            Path.home()
            / "Library"
            / "Application Support"
            / "com.zayn"
            / "data"
        )
    data_dir.mkdir(parents=True, exist_ok=True)
    return data_dir


DATA_DIR = get_zayn_data_dir()
