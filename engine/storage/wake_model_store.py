"""Store and manage wake word model files (e.g. .ppn, .onnx) in App Support."""

from __future__ import annotations

import shutil
from pathlib import Path
from typing import Optional

from engine.paths import DATA_DIR

WAKE_MODELS_DIR = DATA_DIR / "voice" / "wake"
OPENWAKEWORD_DIR = WAKE_MODELS_DIR / "openwakeword"
OPENWAKEWORD_RUNTIME_DIR = OPENWAKEWORD_DIR / "runtime"
OPENWAKEWORD_MODELS_DIR = OPENWAKEWORD_DIR / "wake_models"


def init_store() -> None:
    """Ensure the wake models directories exist."""
    WAKE_MODELS_DIR.mkdir(parents=True, exist_ok=True)
    OPENWAKEWORD_RUNTIME_DIR.mkdir(parents=True, exist_ok=True)
    OPENWAKEWORD_MODELS_DIR.mkdir(parents=True, exist_ok=True)


def save_model(filename: str, data: bytes, category: str = "general") -> Path:
    """Save a model file to the wake models directory."""
    init_store()
    # Basic validation: ensure it's a supported extension
    suffix = Path(filename).suffix.lower()
    if suffix not in {".ppn", ".onnx"}:
        raise ValueError(f"Unsupported model extension: {suffix}")
    
    # Secure filename: only allow alpha-numeric and underscores/hyphens
    safe_name = "".join(c for c in filename if c.isalnum() or c in "._-").strip()
    if not safe_name:
        raise ValueError("Invalid model filename")
        
    if category == "oww_runtime":
        dest = OPENWAKEWORD_RUNTIME_DIR / safe_name
    elif category == "oww_wake":
        dest = OPENWAKEWORD_MODELS_DIR / safe_name
    else:
        dest = WAKE_MODELS_DIR / safe_name
        
    dest.write_bytes(data)
    return dest


def get_model_path(filename: str, category: str = "general") -> Optional[Path]:
    """Get the path to a saved model file if it exists."""
    if not filename:
        return None
        
    if category == "oww_runtime":
        path = OPENWAKEWORD_RUNTIME_DIR / filename
    elif category == "oww_wake":
        path = OPENWAKEWORD_MODELS_DIR / filename
    else:
        path = WAKE_MODELS_DIR / filename
        
    return path if path.exists() else None


def list_models(category: str = "general") -> list[dict]:
    """List all available model files and their metadata."""
    if category == "oww_runtime":
        target_dir = OPENWAKEWORD_RUNTIME_DIR
    elif category == "oww_wake":
        target_dir = OPENWAKEWORD_MODELS_DIR
    else:
        target_dir = WAKE_MODELS_DIR
        
    if not target_dir.exists():
        return []
    
    models = []
    for p in target_dir.iterdir():
        if p.is_file() and p.suffix.lower() in {".ppn", ".onnx"}:
            filename = p.name.lower()
            model_type = "custom"
            if "hey_zayn" in filename:
                model_type = "hey_zayn"
            elif "prototype" in filename:
                model_type = "prototype"
            elif "hey_jarvis" in filename or "jarvis" in filename:
                model_type = "hey_jarvis"
                
            models.append({
                "filename": p.name,
                "label": p.stem,
                "model_type": model_type,
                "size_bytes": p.stat().st_size,
                "updated_at": p.stat().st_mtime,
                "category": category
            })
    return sorted(models, key=lambda x: x["filename"])


def delete_model(filename: str, category: str = "general") -> bool:
    """Delete a model file."""
    path = get_model_path(filename, category)
    if path and path.exists() and path.is_file():
        path.unlink()
        return True
    return False
