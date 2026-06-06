"""openWakeWord local wake provider shell.

This module intentionally does not fake wake detections. It reports readiness
based on optional local dependencies, local audio availability, and
user-provided model files. The real detection loop remains gated until the
required openWakeWord runtime models and a wake-word model are installed.
"""

import importlib.util
import threading
import time
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional, Callable

import numpy as np

from engine.storage import wake_model_store

logger = logging.getLogger("zayn.voice.wake.oww")

REQUIRED_PACKAGES = ("openwakeword", "onnxruntime", "sounddevice")
FEATURE_MODEL_FILENAMES = ("melspectrogram.onnx", "embedding_model.onnx")

# Global worker state
_WORKER_THREAD: Optional[threading.Thread] = None
_STOP_EVENT = threading.Event()
_PAUSE_EVENT = threading.Event()
_WORKER_STATE = "stopped"
_LAST_ERROR = ""
_LAST_DETECTION_AT = ""
_DETECTION_CALLBACK: Optional[Callable[[str, float], None]] = None

# Calibration/Live metrics
_CURRENT_SCORE = 0.0
_MAX_SCORE = 0.0
_DETECTION_COUNT = 0
_CALIBRATION_MODE = False
_ACTIVE_MODEL_STEM = ""


@dataclass
class OpenWakeWordStatus:
    status: str
    ready: bool
    dependency_status: dict[str, bool]
    audio_status: str
    audio_devices: list[dict[str, Any]]
    model_configured: bool
    runtime_models_configured: bool
    model_label: str
    model_type: str
    threshold: float
    listening: bool
    last_detection_at: str
    last_error: str
    message: str
    # Calibration metrics
    current_score: float = 0.0
    max_score: float = 0.0
    detection_count: int = 0
    calibration_mode: bool = False
    cooldown_ms: int = 2000

    def model_dump(self) -> dict[str, Any]:
        return {
            "status": self.status,
            "ready": self.ready,
            "dependency_status": self.dependency_status,
            "audio_status": self.audio_status,
            "audio_devices": self.audio_devices,
            "model_configured": self.model_configured,
            "runtime_models_configured": self.runtime_models_configured,
            "model_label": self.model_label,
            "model_type": self.model_type,
            "threshold": self.threshold,
            "listening": self.listening,
            "last_detection_at": self.last_detection_at,
            "last_error": self.last_error,
            "message": self.message,
            "current_score": self.current_score,
            "max_score": self.max_score,
            "detection_count": self.detection_count,
            "calibration_mode": self.calibration_mode,
            "cooldown_ms": self.cooldown_ms,
        }


def dependency_status() -> dict[str, bool]:
    return {name: importlib.util.find_spec(name) is not None for name in REQUIRED_PACKAGES}


def _safe_threshold(config: dict[str, Any]) -> float:
    try:
        value = float(config.get("threshold", 0.5))
    except (TypeError, ValueError):
        return 0.5
    return min(max(value, 0.05), 0.99)


def audio_devices() -> tuple[str, list[dict[str, Any]], str]:
    """Return safe local input device metadata without opening the microphone."""
    if importlib.util.find_spec("sounddevice") is None:
        return "dependency_missing", [], ""

    try:
        import sounddevice as sd

        devices = []
        default_input = -1
        try:
            default_input = sd.default.device[0]
        except Exception:
            pass

        for index, device in enumerate(sd.query_devices()):
            max_input_channels = int(device.get("max_input_channels", 0))
            if max_input_channels <= 0:
                continue
            
            hostapi_name = "Unknown"
            try:
                hostapi_info = sd.query_hostapis(int(device.get("hostapi", -1)))
                hostapi_name = hostapi_info.get("name", "Unknown")
            except Exception:
                pass

            devices.append(
                {
                    "id": f"sounddevice:{index}",
                    "index": index,
                    "name": str(device.get("name", "")),
                    "hostapi": hostapi_name,
                    "max_input_channels": max_input_channels,
                    "default_samplerate": float(device.get("default_samplerate", 0.0)),
                    "is_default_input": index == default_input
                }
            )
        return ("ready" if devices else "no_input_devices", devices, "")
    except Exception as exc:  # pragma: no cover - hardware/environment dependent
        return "error", [], f"{type(exc).__name__}: {exc}"


def configured_onnx_model(model_path: str = "") -> Path | None:
    if model_path:
        path = wake_model_store.get_model_path(model_path, category="oww_wake")
        if path and path.suffix.lower() == ".onnx":
            return path
    for item in wake_model_store.list_models("oww_wake"):
        filename = item.get("filename", "")
        if str(filename).lower().endswith(".onnx"):
            return wake_model_store.get_model_path(str(filename), category="oww_wake")
    return None


def configured_runtime_models() -> dict[str, Path]:
    models = {}
    for filename in FEATURE_MODEL_FILENAMES:
        path = wake_model_store.get_model_path(filename, category="oww_runtime")
        if path and path.suffix.lower() == ".onnx":
            models[filename] = path
    return models


def get_status(config: dict[str, Any] | None = None) -> OpenWakeWordStatus:
    config = config or {}
    deps = dependency_status()
    missing = [name for name, present in deps.items() if not present]
    audio_status, devices, audio_error = audio_devices() if deps.get("sounddevice") else ("dependency_missing", [], "")
    
    # Check for models in the specific openwakeword category
    model_path = configured_onnx_model(str(config.get("model_path") or ""))
    runtime_models = configured_runtime_models()
    
    model_label = str(config.get("model_label") or (model_path.stem if model_path else ""))
    model_type = "none"
    if model_path:
        filename = model_path.name.lower()
        if "hey_zayn" in filename:
            model_type = "hey_zayn"
        elif "prototype" in filename:
            model_type = "prototype"
        elif "hey_jarvis" in filename or "jarvis" in filename:
            model_type = "hey_jarvis"
        else:
            model_type = "custom"

    threshold = _safe_threshold(config)
    cooldown_ms = int(config.get("cooldown_ms") or 2000)

    if missing:
        return OpenWakeWordStatus(
            status="dependency_missing",
            ready=False,
            dependency_status=deps,
            audio_status=audio_status,
            audio_devices=devices,
            model_configured=bool(model_path),
            runtime_models_configured=len(runtime_models) == len(FEATURE_MODEL_FILENAMES),
            model_label=model_label,
            model_type=model_type,
            threshold=threshold,
            listening=False,
            last_detection_at=_LAST_DETECTION_AT,
            last_error=audio_error or _LAST_ERROR,
            message=f"Missing local dependency: {', '.join(missing)}.",
            cooldown_ms=cooldown_ms
        )
    if audio_status != "ready":
        return OpenWakeWordStatus(
            status="audio_unavailable",
            ready=False,
            dependency_status=deps,
            audio_status=audio_status,
            audio_devices=devices,
            model_configured=bool(model_path),
            runtime_models_configured=len(runtime_models) == len(FEATURE_MODEL_FILENAMES),
            model_label=model_label,
            model_type=model_type,
            threshold=threshold,
            listening=False,
            last_detection_at=_LAST_DETECTION_AT,
            last_error=audio_error or _LAST_ERROR,
            message="Local audio input is not available for openWakeWord.",
            cooldown_ms=cooldown_ms
        )
    if len(runtime_models) != len(FEATURE_MODEL_FILENAMES):
        missing_runtime = ", ".join(
            filename for filename in FEATURE_MODEL_FILENAMES
            if filename not in runtime_models
        )
        return OpenWakeWordStatus(
            status="runtime_model_missing",
            ready=False,
            dependency_status=deps,
            audio_status=audio_status,
            audio_devices=devices,
            model_configured=bool(model_path),
            runtime_models_configured=False,
            model_label=model_label,
            model_type=model_type,
            threshold=threshold,
            listening=False,
            last_detection_at=_LAST_DETECTION_AT,
            last_error=_LAST_ERROR,
            message=f"Missing openWakeWord runtime model file: {missing_runtime}.",
            cooldown_ms=cooldown_ms
        )
    if not model_path:
        return OpenWakeWordStatus(
            status="model_missing",
            ready=False,
            dependency_status=deps,
            audio_status=audio_status,
            audio_devices=devices,
            model_configured=False,
            runtime_models_configured=True,
            model_label="",
            model_type="none",
            threshold=threshold,
            listening=False,
            last_detection_at=_LAST_DETECTION_AT,
            last_error=_LAST_ERROR,
            message="Add a local openWakeWord ONNX model under App Support to enable this provider.",
            cooldown_ms=cooldown_ms
        )
    
    return OpenWakeWordStatus(
        status=_WORKER_STATE if _WORKER_STATE not in {"setup_ready", "stopped"} else "ready",
        ready=True,
        dependency_status=deps,
        audio_status=audio_status,
        audio_devices=devices,
        model_configured=True,
        runtime_models_configured=True,
        model_label=model_label,
        model_type=model_type,
        threshold=threshold,
        listening=_WORKER_STATE == "listening",
        last_detection_at=_LAST_DETECTION_AT,
        last_error=_LAST_ERROR,
        message="openWakeWord is ready for local detection.",
        current_score=_CURRENT_SCORE,
        max_score=_MAX_SCORE,
        detection_count=_DETECTION_COUNT,
        calibration_mode=_CALIBRATION_MODE,
        cooldown_ms=cooldown_ms
    )


def _worker_loop(config: dict[str, Any]):
    global _WORKER_STATE, _LAST_ERROR, _LAST_DETECTION_AT, _CURRENT_SCORE, _MAX_SCORE, _DETECTION_COUNT
    
    try:
        import openwakeword
        import sounddevice as sd
        
        model_path = configured_onnx_model(str(config.get("model_path") or ""))
        runtime_models = configured_runtime_models()
        
        if not model_path or len(runtime_models) != len(FEATURE_MODEL_FILENAMES):
            _WORKER_STATE = "error"
            _LAST_ERROR = "Models missing at worker start."
            return

        # Initialize model
        oww_model = openwakeword.Model(
            wakeword_models=[str(model_path)],
            melspectrogram_model_path=str(runtime_models["melspectrogram.onnx"]),
            embedding_model_path=str(runtime_models["embedding_model.onnx"]),
            inference_framework="onnxruntime"
        )
        
        threshold = _safe_threshold(config)
        cooldown_ms = int(config.get("cooldown_ms") or 2000)
        
        # Microphone selection
        device_index = config.get("selected_input_device_index")
        if device_index is None or device_index < 0:
            device_index = None # Use default
            
        sample_rate = 16000
        chunk_size = 1280  # 80ms at 16kHz
        
        # Cooldown to avoid double triggers
        cooldown_end = 0
        
        _WORKER_STATE = "listening"
        logger.info(f"openWakeWord listening for {model_path.stem} on device {device_index}...")

        def audio_callback(indata, frames, time_info, status):
            global _WORKER_STATE, _LAST_DETECTION_AT, _CURRENT_SCORE, _MAX_SCORE, _DETECTION_COUNT
            if status:
                logger.warning(f"Audio status: {status}")
            
            if _PAUSE_EVENT.is_set():
                _CURRENT_SCORE = 0.0
                return

            # Indata is (chunk_size, 1) float32
            audio_data = (indata.flatten() * 32767).astype(np.int16)
            
            prediction = oww_model.predict(audio_data)
            
            for model_name, score in prediction.items():
                _CURRENT_SCORE = float(score)
                if _CURRENT_SCORE > _MAX_SCORE:
                    _MAX_SCORE = _CURRENT_SCORE
                
                if score >= threshold:
                    now = time.time()
                    if now > cooldown_end:
                        logger.info(f"Wake phrase detected: {model_name} (score: {score:.2f})")
                        _LAST_DETECTION_AT = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
                        _WORKER_STATE = "detected"
                        _DETECTION_COUNT += 1
                        
                        if _DETECTION_CALLBACK:
                            _DETECTION_CALLBACK(model_name, float(score))
                        
                        # Reset state to listening after a brief moment so pollers see it
                        def _reset_detected():
                            global _WORKER_STATE
                            time.sleep(0.5)
                            if _WORKER_STATE == "detected":
                                _WORKER_STATE = "listening"
                        
                        threading.Thread(target=_reset_detected, daemon=True).start()
                        
                        cooldown_end = now + (cooldown_ms / 1000.0)

        with sd.InputStream(
            device=device_index,
            samplerate=sample_rate,
            channels=1,
            dtype="float32",
            blocksize=chunk_size,
            callback=audio_callback
        ):
            while not _STOP_EVENT.is_set():
                time.sleep(0.1)
                
        _WORKER_STATE = "stopped"

    except Exception as exc:
        _WORKER_STATE = "error"
        _LAST_ERROR = f"{type(exc).__name__}: {exc}"
        logger.exception("openWakeWord worker crashed")


def start(config: dict[str, Any] | None = None, on_detected: Optional[Callable[[str, float], None]] = None, force_restart: bool = False) -> dict[str, Any]:
    global _WORKER_THREAD, _STOP_EVENT, _PAUSE_EVENT, _WORKER_STATE, _LAST_ERROR, _DETECTION_CALLBACK, _CALIBRATION_MODE
    
    config = config or {}
    status = get_status(config)
    if not status.ready:
        return status.model_dump()

    if _WORKER_THREAD and _WORKER_THREAD.is_alive():
        if force_restart:
            stop()
        else:
            _STOP_EVENT.clear()
            _PAUSE_EVENT.clear()
            _DETECTION_CALLBACK = on_detected
            return get_status(config).model_dump()

    _STOP_EVENT.clear()
    _PAUSE_EVENT.clear()
    _DETECTION_CALLBACK = on_detected
    _LAST_ERROR = ""
    
    _WORKER_THREAD = threading.Thread(
        target=_worker_loop,
        args=(config,),
        name="openWakeWordWorker",
        daemon=True
    )
    _WORKER_THREAD.start()
    
    # Wait briefly for start
    time.sleep(0.2)
    
    return get_status(config).model_dump()


def stop() -> dict[str, Any]:
    global _WORKER_STATE, _CALIBRATION_MODE, _CURRENT_SCORE
    _STOP_EVENT.set()
    if _WORKER_THREAD:
        _WORKER_THREAD.join(timeout=1.0)
    _WORKER_STATE = "stopped"
    _CALIBRATION_MODE = False
    _CURRENT_SCORE = 0.0
    return {
        "status": "stopped",
        "ready": False,
        "listening": False,
        "message": "openWakeWord local wake worker is stopped.",
    }


def pause() -> dict[str, Any]:
    _PAUSE_EVENT.set()
    return {
        "status": "paused",
        "ready": True,
        "listening": False,
        "message": "openWakeWord local wake worker is paused.",
    }


def resume(config: dict[str, Any] | None = None) -> dict[str, Any]:
    _PAUSE_EVENT.clear()
    status = get_status(config).model_dump()
    return {
        **status,
        "status": "listening" if status["ready"] else status["status"],
        "listening": status["ready"],
        "message": "openWakeWord local wake worker resumed." if status["ready"] else status["message"],
    }


def reset_calibration() -> dict[str, Any]:
    global _MAX_SCORE, _DETECTION_COUNT
    _MAX_SCORE = 0.0
    _DETECTION_COUNT = 0
    return {"status": "ok", "message": "Calibration metrics reset."}
