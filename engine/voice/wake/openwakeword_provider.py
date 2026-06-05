"""openWakeWord local wake provider shell.

This module intentionally does not fake wake detections. It reports readiness
based on optional local dependencies, local audio availability, and
user-provided model files. The real detection loop remains gated until the
required openWakeWord runtime models and a wake-word model are installed.
"""

from __future__ import annotations

import importlib.util
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from engine.storage import wake_model_store


REQUIRED_PACKAGES = ("openwakeword", "onnxruntime", "sounddevice")
FEATURE_MODEL_FILENAMES = ("melspectrogram.onnx", "embedding_model.onnx")
WORKER_STATE = "stopped"
LAST_ERROR = ""
LAST_DETECTION_AT = ""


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
    threshold: float
    listening: bool
    last_detection_at: str
    last_error: str
    message: str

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
            "threshold": self.threshold,
            "listening": self.listening,
            "last_detection_at": self.last_detection_at,
            "last_error": self.last_error,
            "message": self.message,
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
        for index, device in enumerate(sd.query_devices()):
            max_input_channels = int(device.get("max_input_channels", 0))
            if max_input_channels <= 0:
                continue
            devices.append(
                {
                    "index": index,
                    "name": str(device.get("name", "")),
                    "hostapi": int(device.get("hostapi", -1)),
                    "max_input_channels": max_input_channels,
                    "default_samplerate": float(device.get("default_samplerate", 0.0)),
                }
            )
        return ("ready" if devices else "no_input_devices", devices, "")
    except Exception as exc:  # pragma: no cover - hardware/environment dependent
        return "error", [], f"{type(exc).__name__}: {exc}"


def configured_onnx_model(model_path: str = "") -> Path | None:
    if model_path:
        path = wake_model_store.get_model_path(model_path)
        if path and path.suffix.lower() == ".onnx":
            return path
    for item in wake_model_store.list_models():
        filename = item.get("filename", "")
        if str(filename).lower().endswith(".onnx"):
            return wake_model_store.get_model_path(str(filename))
    return None


def configured_runtime_models() -> list[Path]:
    models = []
    for filename in FEATURE_MODEL_FILENAMES:
        path = wake_model_store.get_model_path(filename)
        if path and path.suffix.lower() == ".onnx":
            models.append(path)
    return models


def get_status(config: dict[str, Any] | None = None) -> OpenWakeWordStatus:
    config = config or {}
    deps = dependency_status()
    missing = [name for name, present in deps.items() if not present]
    audio_status, devices, audio_error = audio_devices() if deps.get("sounddevice") else ("dependency_missing", [], "")
    model_path = configured_onnx_model(str(config.get("model_path") or ""))
    runtime_models = configured_runtime_models()
    model_label = str(config.get("model_label") or (model_path.stem if model_path else ""))
    threshold = _safe_threshold(config)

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
            threshold=threshold,
            listening=False,
            last_detection_at=LAST_DETECTION_AT,
            last_error=audio_error or LAST_ERROR,
            message=f"Missing local dependency: {', '.join(missing)}.",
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
            threshold=threshold,
            listening=False,
            last_detection_at=LAST_DETECTION_AT,
            last_error=audio_error or LAST_ERROR,
            message="Local audio input is not available for openWakeWord.",
        )
    if len(runtime_models) != len(FEATURE_MODEL_FILENAMES):
        missing_runtime = ", ".join(
            filename for filename in FEATURE_MODEL_FILENAMES
            if not wake_model_store.get_model_path(filename)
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
            threshold=threshold,
            listening=False,
            last_detection_at=LAST_DETECTION_AT,
            last_error=LAST_ERROR,
            message=f"Missing openWakeWord runtime model file: {missing_runtime}.",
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
            threshold=threshold,
            listening=False,
            last_detection_at=LAST_DETECTION_AT,
            last_error=LAST_ERROR,
            message="Add a local openWakeWord ONNX model under App Support to enable this provider.",
        )
    return OpenWakeWordStatus(
        status="ready",
        ready=True,
        dependency_status=deps,
        audio_status=audio_status,
        audio_devices=devices,
        model_configured=True,
        runtime_models_configured=True,
        model_label=model_label,
        threshold=threshold,
        listening=WORKER_STATE == "listening",
        last_detection_at=LAST_DETECTION_AT,
        last_error=LAST_ERROR,
        message="openWakeWord dependencies, audio input, runtime models, and wake model are available.",
    )


def start(config: dict[str, Any] | None = None) -> dict[str, Any]:
    global WORKER_STATE, LAST_ERROR
    status = get_status(config).model_dump()
    if not status["ready"]:
        WORKER_STATE = "stopped"
        return {**status, "listening": False}

    # V-7D proves dependencies/audio and keeps the actual detection loop gated
    # until model acquisition for the real wake phrase is approved.
    WORKER_STATE = "setup_ready"
    LAST_ERROR = ""
    return {
        **status,
        "status": "setup_ready",
        "listening": False,
        "message": "openWakeWord is setup-ready. Live detection remains gated until the local model set is approved.",
    }


def stop() -> dict[str, Any]:
    global WORKER_STATE
    WORKER_STATE = "stopped"
    return {
        "status": "stopped",
        "ready": False,
        "listening": False,
        "message": "openWakeWord local wake worker is stopped.",
    }


def pause() -> dict[str, Any]:
    global WORKER_STATE
    if WORKER_STATE in {"listening", "setup_ready"}:
        WORKER_STATE = "paused"
    return {
        "status": "paused",
        "ready": False,
        "listening": False,
        "message": "openWakeWord local wake worker is paused.",
    }


def resume(config: dict[str, Any] | None = None) -> dict[str, Any]:
    status = get_status(config).model_dump()
    if not status["ready"]:
        return {**status, "listening": False}
    return start(config)
