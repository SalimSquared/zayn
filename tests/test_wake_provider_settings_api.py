import os
import json
import tempfile
import sys
from pathlib import Path
from io import BytesIO

# Add project root to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.settings.local_settings import get_settings, save_settings_file
import engine.settings.local_settings as ls
from engine.storage import wake_model_store

def test_wake_provider_settings_defaults():
    settings = get_settings()
    assert "voice_presence" in settings
    vp = settings["voice_presence"]
    assert vp["wake_provider"] == "manual_test"
    assert "porcupine" in vp
    assert "openwakeword" in vp
    assert vp["porcupine"]["access_key"] == ""
    assert vp["openwakeword"]["model_path"] == ""
    print("test_wake_provider_settings_defaults passed")

def test_model_store_basics():
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        orig_dir = wake_model_store.WAKE_MODELS_DIR
        wake_model_store.WAKE_MODELS_DIR = tmp_path
        
        try:
            model_data = b"fake-ppn-data"
            filename = "test_model.ppn"
            saved_path = wake_model_store.save_model(filename, model_data)
            
            assert saved_path.exists()
            assert saved_path.read_bytes() == model_data
            
            models = wake_model_store.list_models()
            assert len(models) == 1
            assert models[0]["filename"] == filename
            
            wake_model_store.delete_model(filename)
            assert not saved_path.exists()
            assert len(wake_model_store.list_models()) == 0
            print("test_model_store_basics passed")
        finally:
            wake_model_store.WAKE_MODELS_DIR = orig_dir

def test_invalid_model_extension():
    try:
        wake_model_store.save_model("test.txt", b"data")
        assert False, "Should have raised ValueError"
    except ValueError:
        print("test_invalid_model_extension passed")

def test_wake_status_lists_provider_pivot():
    from fastapi.testclient import TestClient
    from engine.api.main import app

    client = TestClient(app)
    resp = client.get("/voice/wake/status")
    assert resp.status_code == 200
    body = resp.json()
    assert body["wake_provider"] == "manual_test"
    assert body["providers"]["manual_test"]["ready"] is True
    assert body["providers"]["porcupine_web"]["status"] in {"ready", "setup_required"}
    assert body["providers"]["openwakeword_local"]["status"] in {
        "ready",
        "audio_unavailable",
        "dependency_missing",
        "model_missing",
        "runtime_model_missing",
    }
    assert body["providers"]["sherpa_onnx_future"]["status"] == "future"
    assert "access_key" not in body["porcupine"]
    print("test_wake_status_lists_provider_pivot passed")

def test_openwakeword_routes_are_safe_without_worker():
    from fastapi.testclient import TestClient
    from engine.api.main import app

    client = TestClient(app)
    status_resp = client.get("/voice/wake/openwakeword/status")
    assert status_resp.status_code == 200
    status_body = status_resp.json()
    assert status_body["status"] in {
        "ready",
        "audio_unavailable",
        "dependency_missing",
        "model_missing",
        "runtime_model_missing",
    }
    assert "access_key" not in json.dumps(status_body).lower()

    for route in [
        "/voice/wake/openwakeword/start",
        "/voice/wake/openwakeword/pause",
        "/voice/wake/openwakeword/resume",
        "/voice/wake/openwakeword/stop",
    ]:
        resp = client.post(route)
        assert resp.status_code == 200
        assert "access_key" not in resp.text.lower()
    print("test_openwakeword_routes_are_safe_without_worker passed")

if __name__ == "__main__":
    test_wake_provider_settings_defaults()
    test_model_store_basics()
    test_invalid_model_extension()
    test_wake_status_lists_provider_pivot()
    test_openwakeword_routes_are_safe_without_worker()
