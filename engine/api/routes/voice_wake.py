"""Wake word configuration routes."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from engine.storage import wake_model_store
from engine.settings.local_settings import get_settings, save_settings_file

router = APIRouter(tags=["voice"])


@router.get("/voice/wake/porcupine-credentials")
def porcupine_credentials() -> dict:
    """Return AccessKey and model URL for Porcupine Web (local only)."""
    settings = get_settings()
    voice_presence = settings.get("voice_presence", {})
    porcupine = voice_presence.get("porcupine", {})
    
    access_key = porcupine.get("access_key", "")
    model_path = porcupine.get("keyword_model_path", "")
    
    if not access_key or not model_path:
        raise HTTPException(status_code=400, detail="Porcupine is not fully configured.")
        
    return {
        "access_key": access_key,
        "keyword_model_filename": model_path,
        "sensitivity": porcupine.get("sensitivity", 0.5)
    }


@router.get("/voice/wake/status")
def wake_status() -> dict:
    """Return configured wake word provider status."""
    settings = get_settings()
    voice_presence = settings.get("voice_presence", {})
    porcupine = voice_presence.get("porcupine", {})
    
    return {
        "wake_provider": voice_presence.get("wake_provider", "manual_test"),
        "local_wake_detection_enabled": voice_presence.get("local_wake_detection_enabled", False),
        "porcupine": {
            "access_key_configured": bool(porcupine.get("access_key")),
            "keyword_model_configured": bool(porcupine.get("keyword_model_path")),
            "keyword_model_label": porcupine.get("keyword_model_label"),
            "sensitivity": porcupine.get("sensitivity", 0.5)
        },
        "available_models": wake_model_store.list_models()
    }


@router.post("/voice/wake/picovoice-key")
async def update_picovoice_key(
    access_key: str = Form(...),
) -> dict:
    """Update the Picovoice AccessKey."""
    settings = get_settings()
    if "voice_presence" not in settings:
        settings["voice_presence"] = {}
    if "porcupine" not in settings["voice_presence"]:
        settings["voice_presence"]["porcupine"] = {}
        
    settings["voice_presence"]["porcupine"]["access_key"] = access_key.strip()
    save_settings_file(settings)
    return {"status": "ok", "message": "Picovoice AccessKey updated."}


@router.delete("/voice/wake/picovoice-key")
async def delete_picovoice_key() -> dict:
    """Remove the Picovoice AccessKey."""
    settings = get_settings()
    if "voice_presence" in settings and "porcupine" in settings["voice_presence"]:
        settings["voice_presence"]["porcupine"]["access_key"] = ""
        save_settings_file(settings)
    return {"status": "ok", "message": "Picovoice AccessKey removed."}


@router.post("/voice/wake/keyword-model")
async def upload_keyword_model(
    model_file: UploadFile = File(...),
) -> dict:
    """Upload a keyword model file (.ppn or .onnx)."""
    try:
        data = await model_file.read()
        saved_path = wake_model_store.save_model(model_file.filename, data)
        
        settings = get_settings()
        if "voice_presence" not in settings:
            settings["voice_presence"] = {}
        if "porcupine" not in settings["voice_presence"]:
            settings["voice_presence"]["porcupine"] = {}
            
        settings["voice_presence"]["porcupine"]["keyword_model_path"] = saved_path.name
        settings["voice_presence"]["porcupine"]["keyword_model_label"] = saved_path.stem
        save_settings_file(settings)
        
        return {
            "status": "ok", 
            "message": f"Model {model_file.filename} saved.",
            "model": {
                "filename": saved_path.name,
                "label": saved_path.stem,
                "size_bytes": len(data)
            }
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/voice/wake/keyword-model")
async def delete_keyword_model() -> dict:
    """Remove the configured keyword model."""
    settings = get_settings()
    if "voice_presence" in settings and "porcupine" in settings["voice_presence"]:
        filename = settings["voice_presence"]["porcupine"].get("keyword_model_path")
        if filename:
            wake_model_store.delete_model(filename)
            settings["voice_presence"]["porcupine"]["keyword_model_path"] = ""
            settings["voice_presence"]["porcupine"]["keyword_model_label"] = ""
            save_settings_file(settings)
    return {"status": "ok", "message": "Keyword model removed."}


@router.get("/voice/wake/keyword-model/{filename}")
async def download_keyword_model(filename: str) -> FileResponse:
    """Download a keyword model file (local only)."""
    path = wake_model_store.get_model_path(filename)
    if not path:
        raise HTTPException(status_code=404, detail="Model file not found.")
    return FileResponse(path)
