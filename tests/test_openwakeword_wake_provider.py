import sys
from pathlib import Path


sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


def test_openwakeword_status_is_safe_without_dependencies():
    from engine.voice.wake import openwakeword_provider

    status = openwakeword_provider.get_status({}).model_dump()
    assert status["status"] in {"dependency_missing", "model_missing", "ready"}
    assert "dependency_status" in status
    assert "message" in status
    assert "access_key" not in str(status).lower()
    print("test_openwakeword_status_is_safe_without_dependencies passed")


def test_openwakeword_start_never_fakes_detection():
    from engine.voice.wake import openwakeword_provider

    result = openwakeword_provider.start({})
    assert result["status"] in {"dependency_missing", "model_missing", "setup_ready"}
    assert result.get("listening") is False
    assert "message" in result
    print("test_openwakeword_start_never_fakes_detection passed")


if __name__ == "__main__":
    test_openwakeword_status_is_safe_without_dependencies()
    test_openwakeword_start_never_fakes_detection()
