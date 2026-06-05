"""Wake word configuration routes."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from engine.storage import wake_model_store
from engine.settings.local_settings import get_settings, save_settings_file
from engine.voice.wake import openwakeword_provider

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
    openwakeword = voice_presence.get("openwakeword", {})
    openwakeword_status = openwakeword_provider.get_status(openwakeword).model_dump()
    
    return {
        "wake_provider": voice_presence.get("wake_provider", "manual_test"),
        "local_wake_detection_enabled": voice_presence.get("local_wake_detection_enabled", False),
        "providers": {
            "manual_test": {
                "status": "ready",
                "ready": True,
                "message": "Manual wake trigger is always available for testing.",
            },
            "porcupine_web": {
                "status": "ready" if porcupine.get("access_key") and porcupine.get("keyword_model_path") else "setup_required",
                "ready": bool(porcupine.get("access_key") and porcupine.get("keyword_model_path")),
                "message": "Optional Picovoice setup. Requires AccessKey and Web .ppn model.",
            },
            "openwakeword_local": openwakeword_status,
            "sherpa_onnx_future": {
                "status": "future",
                "ready": False,
                "message": "sherpa-onnx is a future heavier local wake candidate.",
            },
        },
        "porcupine": {
            "access_key_configured": bool(porcupine.get("access_key")),
            "keyword_model_configured": bool(porcupine.get("keyword_model_path")),
            "keyword_model_label": porcupine.get("keyword_model_label"),
            "sensitivity": porcupine.get("sensitivity", 0.5)
        },
        "openwakeword": openwakeword_status,
        "available_models": wake_model_store.list_models()
    }


@router.post("/voice/wake/openwakeword/start")
def start_openwakeword() -> dict:
    """Start the local openWakeWord provider if dependencies/model are ready."""
    settings = get_settings()
    config = settings.get("voice_presence", {}).get("openwakeword", {})
    return openwakeword_provider.start(config)


@router.get("/voice/wake/openwakeword/status")
def openwakeword_status() -> dict:
    """Return detailed local openWakeWord provider status."""
    settings = get_settings()
    config = settings.get("voice_presence", {}).get("openwakeword", {})
    return openwakeword_provider.get_status(config).model_dump()


@router.get("/voice/wake/openwakeword/devices")
def openwakeword_devices() -> list[dict]:
    """List available local audio input devices for openWakeWord."""
    status, devices, error = openwakeword_provider.audio_devices()
    return devices


@router.post("/voice/wake/openwakeword/calibration/start")
def start_openwakeword_calibration(reset_metrics: bool = True) -> dict:
    """Start openWakeWord in calibration mode (live scoring)."""
    if reset_metrics:
        openwakeword_provider.reset_calibration()
    settings = get_settings()
    config = settings.get("voice_presence", {}).get("openwakeword", {}).copy()
    config["calibration_mode"] = True
    return openwakeword_provider.start(config, force_restart=True)


@router.post("/voice/wake/openwakeword/calibration/reset")
def reset_openwakeword_calibration() -> dict:
    """Reset max score and detection count in calibration."""
    return openwakeword_provider.reset_calibration()


@router.post("/voice/wake/openwakeword/stop")
def stop_openwakeword() -> dict:
    """Stop the local openWakeWord provider."""
    return openwakeword_provider.stop()


@router.post("/voice/wake/openwakeword/pause")
def pause_openwakeword() -> dict:
    """Pause the local openWakeWord provider."""
    return openwakeword_provider.pause()


@router.post("/voice/wake/openwakeword/resume")
def resume_openwakeword() -> dict:
    """Resume the local openWakeWord provider if setup is ready."""
    settings = get_settings()
    config = settings.get("voice_presence", {}).get("openwakeword", {})
    return openwakeword_provider.resume(config)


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


@router.get("/voice/wake/openwakeword/models")
def list_oww_models() -> dict:
    """List all available openWakeWord models."""
    return {
        "runtime": wake_model_store.list_models("oww_runtime"),
        "wake": wake_model_store.list_models("oww_wake")
    }


@router.post("/voice/wake/openwakeword/models/runtime")
async def upload_oww_runtime_model(
    model_file: UploadFile = File(...),
) -> dict:
    """Upload an openWakeWord runtime feature model (.onnx)."""
    try:
        data = await model_file.read()
        saved_path = wake_model_store.save_model(model_file.filename, data, category="oww_runtime")
        return {
            "status": "ok",
            "message": f"Runtime model {model_file.filename} saved.",
            "model": {
                "filename": saved_path.name,
                "size_bytes": len(data)
            }
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/voice/wake/openwakeword/models/wake")
async def upload_oww_wake_model(
    model_file: UploadFile = File(...),
) -> dict:
    """Upload an openWakeWord wake-word model (.onnx)."""
    try:
        data = await model_file.read()
        saved_path = wake_model_store.save_model(model_file.filename, data, category="oww_wake")
        
        # Optionally update settings to point to this model
        settings = get_settings()
        if "voice_presence" not in settings:
            settings["voice_presence"] = {}
        if "openwakeword" not in settings["voice_presence"]:
            settings["voice_presence"]["openwakeword"] = {}
            
        settings["voice_presence"]["openwakeword"]["model_path"] = saved_path.name
        settings["voice_presence"]["openwakeword"]["model_label"] = saved_path.stem
        save_settings_file(settings)
        
        return {
            "status": "ok",
            "message": f"Wake model {model_file.filename} saved.",
            "model": {
                "filename": saved_path.name,
                "label": saved_path.stem,
                "size_bytes": len(data)
            }
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/voice/wake/openwakeword/models/{category}/{filename}")
async def delete_oww_model(category: str, filename: str) -> dict:
    """Delete an openWakeWord model."""
    if category not in {"oww_runtime", "oww_wake"}:
        raise HTTPException(status_code=400, detail="Invalid model category.")
        
    success = wake_model_store.delete_model(filename, category)
    if not success:
        raise HTTPException(status_code=404, detail="Model file not found.")
        
    return {"status": "ok", "message": f"Model {filename} removed."}
