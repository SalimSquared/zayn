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

def test_openwakeword_calibration_status():
    # Mock deps as present
    with patch("engine.voice.wake.openwakeword_provider.dependency_status") as mock_deps:
        mock_deps.return_value = {"openwakeword": True, "onnxruntime": True, "sounddevice": True}
        # Mock audio devices
        with patch("engine.voice.wake.openwakeword_provider.audio_devices") as mock_audio:
            mock_audio.return_value = ("ready", [{"name": "test mic", "index": 0}], "")
            
            status = openwakeword_provider.get_status({}).model_dump()
            assert "current_score" in status
            assert "max_score" in status
            assert "detection_count" in status
            assert "calibration_mode" in status
            assert "audio_devices" in status
            assert status["audio_devices"][0]["name"] == "test mic"
            print("test_openwakeword_calibration_status passed")

def test_openwakeword_reset_calibration():
    import engine.voice.wake.openwakeword_provider as oww
    oww._MAX_SCORE = 0.95
    oww._DETECTION_COUNT = 5
    
    oww.reset_calibration()
    
    assert oww._MAX_SCORE == 0.0
    assert oww._DETECTION_COUNT == 0
    print("test_openwakeword_reset_calibration passed")

def test_openwakeword_device_enumeration_metadata():
    with patch("importlib.util.find_spec") as mock_find:
        mock_find.return_value = True
        
        mock_sd = MagicMock()
        mock_sd.query_devices.return_value = [
            {"name": "Mic 1", "max_input_channels": 1, "hostapi": 0, "default_samplerate": 44100},
            {"name": "Output 1", "max_input_channels": 0, "hostapi": 0, "default_samplerate": 44100},
        ]
        mock_sd.query_hostapis.return_value = {"name": "Core Audio"}
        mock_sd.default.device = [0, 0]
        
        with patch.dict("sys.modules", {"sounddevice": mock_sd}):
            status, devices, error = openwakeword_provider.audio_devices()
            assert status == "ready"
            assert len(devices) == 1
            assert devices[0]["name"] == "Mic 1"
            assert devices[0]["hostapi"] == "Core Audio"
            assert devices[0]["id"] == "sounddevice:0"
            print("test_openwakeword_device_enumeration_metadata passed")

if __name__ == "__main__":
    test_openwakeword_calibration_status()
    test_openwakeword_reset_calibration()
    test_openwakeword_device_enumeration_metadata()
