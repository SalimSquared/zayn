"""Local settings manager for Zayn.

Loads from environment variables (first priority) and a local JSON file (second priority).
Environment variables override local settings.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Dict

# Repo root -> engine/settings/local_settings.py -> parents[2]
REPO_ROOT = Path(__file__).parents[2]
SETTINGS_DIR = REPO_ROOT / "data" / "settings"
SETTINGS_PATH = SETTINGS_DIR / "zayn_settings.json"

# Support dotenv if available
try:
    import dotenv
    dotenv.load_dotenv(dotenv_path=REPO_ROOT / ".env.local")
except ImportError:
    pass

DEFAULT_SETTINGS = {
    "llm": {
        "provider": "openai-compatible",
        "base_url": "https://api.openai.com/v1",
        "model": "gpt-3.5-turbo",
        "api_key": ""
    },
    "docling": {
        "python_path": ""
    },
    "exports": {
        "markdown_export_dir": "data/exports/markdown",
        "obsidian_vault_path": "",
        "obsidian_root_folder": "Zayn",
        "write_to_obsidian": False,
        "overwrite_existing": False
    }
}

def load_settings_file() -> Dict[str, Any]:
    """Load settings from the JSON file, or return empty dict if missing/invalid."""
    if not SETTINGS_PATH.exists():
        return {}
    try:
        data = json.loads(SETTINGS_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (json.JSONDecodeError, UnicodeDecodeError):
        return {}

def save_settings_file(settings: Dict[str, Any]) -> None:
    """Save settings to the JSON file."""
    SETTINGS_DIR.mkdir(parents=True, exist_ok=True)
    SETTINGS_PATH.write_text(json.dumps(settings, indent=2, ensure_ascii=False), encoding="utf-8")

def get_settings() -> Dict[str, Any]:
    """Get the active settings, merging defaults, JSON file, and env vars."""
    active = json.loads(json.dumps(DEFAULT_SETTINGS))  # deep copy defaults
    
    # 1. File settings
    file_settings = load_settings_file()
    for section in ["llm", "docling", "exports"]:
        if section in file_settings and isinstance(file_settings[section], dict):
            for k, v in file_settings[section].items():
                if k in active[section]:
                    active[section][k] = v
                    
    # 2. Environment variables override file settings
    env_overrides = {
        "llm": {
            "provider": os.environ.get("ZAYN_LLM_PROVIDER"),
            "base_url": os.environ.get("ZAYN_LLM_BASE_URL"),
            "model": os.environ.get("ZAYN_LLM_MODEL"),
            "api_key": os.environ.get("ZAYN_LLM_API_KEY"),
        },
        "docling": {
            "python_path": os.environ.get("ZAYN_DOCLING_PYTHON")
        }
    }
    
    for section, overrides in env_overrides.items():
        for k, v in overrides.items():
            if v is not None:
                active[section][k] = v
                
    return active

def get_public_settings() -> Dict[str, Any]:
    """Return settings with sensitive fields (API key) masked."""
    settings = get_settings()
    llm = settings.get("llm", {})
    api_key = llm.get("api_key", "")
    
    # Mask API key, add boolean flag
    llm["api_key_configured"] = bool(api_key and api_key.strip())
    if "api_key" in llm:
        del llm["api_key"]
        
    return settings
