import os
import json
import tempfile
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

# Add project root to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.storage import wake_model_store
from engine.voice.wake import openwakeword_provider

def test_openwakeword_status_missing_deps():
    # Mock dependency check to return missing
    with patch("engine.voice.wake.openwakeword_provider.dependency_status") as mock_deps:
        mock_deps.return_value = {"openwakeword": False, "onnxruntime": False, "sounddevice": False}
        status = openwakeword_provider.get_status({})
        assert status.status == "dependency_missing"
        assert status.ready is False
    print("test_openwakeword_status_missing_deps passed")

def test_openwakeword_status_missing_models():
    # Mock deps as present
    with patch("engine.voice.wake.openwakeword_provider.dependency_status") as mock_deps:
        mock_deps.return_value = {"openwakeword": True, "onnxruntime": True, "sounddevice": True}
        # Mock audio devices
        with patch("engine.voice.wake.openwakeword_provider.audio_devices") as mock_audio:
            mock_audio.return_value = ("ready", [{"name": "test mic"}], "")
            
            # Clear models
            with tempfile.TemporaryDirectory() as tmpdir:
                orig_dir = wake_model_store.WAKE_MODELS_DIR
                orig_runtime = wake_model_store.OPENWAKEWORD_RUNTIME_DIR
                orig_models = wake_model_store.OPENWAKEWORD_MODELS_DIR
                
                wake_model_store.WAKE_MODELS_DIR = Path(tmpdir)
                wake_model_store.OPENWAKEWORD_RUNTIME_DIR = Path(tmpdir) / "runtime"
                wake_model_store.OPENWAKEWORD_MODELS_DIR = Path(tmpdir) / "wake_models"
                wake_model_store.init_store()
                
                try:
                    status = openwakeword_provider.get_status({})
                    assert status.status == "runtime_model_missing"
                    
                    # Add runtime models
                    wake_model_store.save_model("melspectrogram.onnx", b"data", category="oww_runtime")
                    wake_model_store.save_model("embedding_model.onnx", b"data", category="oww_runtime")
                    
                    status = openwakeword_provider.get_status({})
                    assert status.status == "model_missing"
                    
                    # Add wake model
                    wake_model_store.save_model("hey_jarvis.onnx", b"data", category="oww_wake")
                    
                    status = openwakeword_provider.get_status({})
                    assert status.status == "ready"
                    assert status.ready is True
                    print("test_openwakeword_status_missing_models passed")
                finally:
                    wake_model_store.WAKE_MODELS_DIR = orig_dir
                    wake_model_store.OPENWAKEWORD_RUNTIME_DIR = orig_runtime
                    wake_model_store.OPENWAKEWORD_MODELS_DIR = orig_models

if __name__ == "__main__":
    test_openwakeword_status_missing_deps()
    test_openwakeword_status_missing_models()
