"""openWakeWord local wake provider shell.

This module intentionally does not fake wake detections. It reports readiness
based on optional local dependencies and a user-provided ONNX model. A later
phase can add the real audio loop once dependency size and packaging are
approved.
"""

from __future__ import annotations

import importlib.util
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from engine.storage import wake_model_store


REQUIRED_PACKAGES = ("openwakeword", "onnxruntime", "sounddevice")


@dataclass
class OpenWakeWordStatus:
    status: str
    ready: bool
    dependency_status: dict[str, bool]
    model_configured: bool
    model_label: str
    message: str

    def model_dump(self) -> dict[str, Any]:
        return {
            "status": self.status,
            "ready": self.ready,
            "dependency_status": self.dependency_status,
            "model_configured": self.model_configured,
            "model_label": self.model_label,
            "message": self.message,
        }


def dependency_status() -> dict[str, bool]:
    return {name: importlib.util.find_spec(name) is not None for name in REQUIRED_PACKAGES}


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


def get_status(config: dict[str, Any] | None = None) -> OpenWakeWordStatus:
    config = config or {}
    deps = dependency_status()
    missing = [name for name, present in deps.items() if not present]
    model_path = configured_onnx_model(str(config.get("model_path") or ""))
    model_label = str(config.get("model_label") or (model_path.stem if model_path else ""))

    if missing:
        return OpenWakeWordStatus(
            status="dependency_missing",
            ready=False,
            dependency_status=deps,
            model_configured=bool(model_path),
            model_label=model_label,
            message=f"Missing local dependency: {', '.join(missing)}.",
        )
    if not model_path:
        return OpenWakeWordStatus(
            status="model_missing",
            ready=False,
            dependency_status=deps,
            model_configured=False,
            model_label="",
            message="Add a local openWakeWord ONNX model under App Support to enable this provider.",
        )
    return OpenWakeWordStatus(
        status="ready",
        ready=True,
        dependency_status=deps,
        model_configured=True,
        model_label=model_label,
        message="openWakeWord dependencies and model are available. Real audio listening is still setup-gated in this prototype.",
    )


def start(config: dict[str, Any] | None = None) -> dict[str, Any]:
    status = get_status(config).model_dump()
    if not status["ready"]:
        return {**status, "listening": False}
    # Real openWakeWord audio capture is intentionally not started in V-7C.
    # It requires explicit packaging approval for audio device dependencies.
    return {
        **status,
        "status": "setup_ready",
        "listening": False,
        "message": "openWakeWord is setup-ready, but the audio worker is not enabled in this phase.",
    }


def stop() -> dict[str, Any]:
    return {
        "status": "stopped",
        "ready": False,
        "listening": False,
        "message": "openWakeWord local wake worker is stopped.",
    }
