"""Store and manage wake word model files (e.g. .ppn, .onnx) in App Support."""

from __future__ import annotations

import shutil
from pathlib import Path
from typing import Optional

from engine.paths import DATA_DIR

WAKE_MODELS_DIR = DATA_DIR / "voice" / "wake"


def init_store() -> None:
    """Ensure the wake models directory exists."""
    WAKE_MODELS_DIR.mkdir(parents=True, exist_ok=True)


def save_model(filename: str, data: bytes) -> Path:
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
        
    dest = WAKE_MODELS_DIR / safe_name
    dest.write_bytes(data)
    return dest


def get_model_path(filename: str) -> Optional[Path]:
    """Get the path to a saved model file if it exists."""
    if not filename:
        return None
    path = WAKE_MODELS_DIR / filename
    return path if path.exists() else None


def list_models() -> list[dict]:
    """List all available model files and their metadata."""
    if not WAKE_MODELS_DIR.exists():
        return []
    
    models = []
    for p in WAKE_MODELS_DIR.iterdir():
        if p.is_file() and p.suffix.lower() in {".ppn", ".onnx"}:
            models.append({
                "filename": p.name,
                "size_bytes": p.stat().st_size,
                "updated_at": p.stat().st_mtime
            })
    return sorted(models, key=lambda x: x["filename"])


def delete_model(filename: str) -> bool:
    """Delete a model file."""
    path = WAKE_MODELS_DIR / filename
    if path.exists() and path.is_file():
        path.unlink()
        return True
    return False
