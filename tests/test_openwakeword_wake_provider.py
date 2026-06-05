import sys
from pathlib import Path


sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


def test_openwakeword_status_is_safe_without_dependencies():
    from engine.voice.wake import openwakeword_provider

    status = openwakeword_provider.get_status({}).model_dump()
    assert status["status"] in {
        "audio_unavailable",
        "dependency_missing",
        "model_missing",
        "ready",
        "runtime_model_missing",
    }
    assert "dependency_status" in status
    assert "audio_status" in status
    assert "audio_devices" in status
    assert "runtime_models_configured" in status
    assert "message" in status
    assert "access_key" not in str(status).lower()
    print("test_openwakeword_status_is_safe_without_dependencies passed")


def test_openwakeword_start_never_fakes_detection():
    from engine.voice.wake import openwakeword_provider

    result = openwakeword_provider.start({})
    assert result["status"] in {
        "audio_unavailable",
        "dependency_missing",
        "model_missing",
        "runtime_model_missing",
        "setup_ready",
        "ready",
    }
    assert result.get("listening") is False
    assert "message" in result
    print("test_openwakeword_start_never_fakes_detection passed")


def test_openwakeword_lifecycle_is_safe_and_idempotent():
    from engine.voice.wake import openwakeword_provider

    paused = openwakeword_provider.pause()
    assert paused["status"] == "paused"
    assert paused.get("listening") is False

    resumed = openwakeword_provider.resume({})
    assert resumed["status"] in {
        "audio_unavailable",
        "dependency_missing",
        "model_missing",
        "runtime_model_missing",
        "setup_ready",
        "ready",
        "listening",
    }
    assert resumed.get("listening") is False

    stopped = openwakeword_provider.stop()
    assert stopped["status"] == "stopped"
    assert stopped.get("listening") is False
    print("test_openwakeword_lifecycle_is_safe_and_idempotent passed")


if __name__ == "__main__":
    test_openwakeword_status_is_safe_without_dependencies()
    test_openwakeword_start_never_fakes_detection()
    test_openwakeword_lifecycle_is_safe_and_idempotent()
