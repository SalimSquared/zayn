"""Centralized path definitions for Zayn."""

import os
from pathlib import Path

# Repo root: engine/paths.py -> parents[1]
REPO_ROOT = Path(__file__).parents[1]

_env_data_dir = os.environ.get("ZAYN_DATA_DIR")
if _env_data_dir:
    DATA_DIR = Path(_env_data_dir).resolve()
else:
    DATA_DIR = REPO_ROOT / "data"
