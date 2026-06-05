import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

# Add project root to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

def test_get_voice_setup_status_logic():
    # We can't import getVoiceSetupStatus directly as it's TS,
    # but we can verify the backend status shape matches what the frontend expects.
    from engine.voice.wake import openwakeword_provider
    
    # Missing models
    with patch("engine.voice.wake.openwakeword_provider.dependency_status") as mock_deps:
        mock_deps.return_value = {"openwakeword": True, "onnxruntime": True, "sounddevice": True}
        with patch("engine.voice.wake.openwakeword_provider.configured_runtime_models") as mock_runtime:
            mock_runtime.return_value = {} # missing
            with patch("engine.voice.wake.openwakeword_provider.configured_onnx_model") as mock_wake:
                mock_wake.return_value = None
                
                status = openwakeword_provider.get_status({}).model_dump()
                assert status["runtime_models_configured"] is False
                assert status["model_configured"] is False
                assert status["ready"] is False
    print("test_get_voice_setup_status_logic passed")

if __name__ == "__main__":
    test_get_voice_setup_status_logic()
