import json
import os
import tempfile
import sys
from pathlib import Path

# Add project root to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.settings.local_settings import get_settings, load_settings_file, save_settings_file
import engine.settings.local_settings as ls

# Mock settings path globally for this test file
_tmp_file = tempfile.NamedTemporaryFile(delete=False)
_tmp_path = Path(_tmp_file.name)
_tmp_file.close()

ls.SETTINGS_PATH = _tmp_path
ls.SETTINGS_DIR = _tmp_path.parent

def test_voice_presence_defaults():
    # Clear env vars that might contaminate the test
    for k in list(os.environ.keys()):
        if k.startswith("ZAYN_VOICE_PRESENCE_"):
            del os.environ[k]
    
    # Ensure fresh state
    if _tmp_path.exists():
        _tmp_path.unlink()
            
    settings = get_settings()
    assert "voice_presence" in settings
    vp = settings["voice_presence"]
    assert vp["enabled"] is False
    assert vp["mode"] == "push_to_talk"
    assert vp["wake_phrase"] == "Hey Zayn"
    assert vp["transcript_preview_required"] is True
    assert vp["store_audio"] is False
    assert vp["conversation_mode"]["turn_taking_enabled"] is True
    assert vp["conversation_mode"]["allow_true_barge_in"] is False
    print("test_voice_presence_defaults passed")

def test_voice_presence_env_overrides():
    os.environ["ZAYN_VOICE_PRESENCE_ENABLED"] = "1"
    os.environ["ZAYN_VOICE_PRESENCE_MODE"] = "in_app_wake"
    os.environ["ZAYN_VOICE_PRESENCE_DEVICE_ID"] = "mic-123"
    os.environ["ZAYN_VOICE_PRESENCE_WAKE_PHRASE"] = "Computer"
    os.environ["ZAYN_VOICE_PRESENCE_TRANSCRIPT_PREVIEW_REQUIRED"] = "false"

    settings = get_settings()
    vp = settings["voice_presence"]
    
    assert vp["enabled"] is True
    assert vp["mode"] == "in_app_wake"
    assert vp["preferred_input_device_id"] == "mic-123"
    assert vp["wake_phrase"] == "Computer"
    assert vp["transcript_preview_required"] is True
    print("test_voice_presence_env_overrides passed")

    del os.environ["ZAYN_VOICE_PRESENCE_ENABLED"]
    del os.environ["ZAYN_VOICE_PRESENCE_MODE"]
    del os.environ["ZAYN_VOICE_PRESENCE_DEVICE_ID"]
    del os.environ["ZAYN_VOICE_PRESENCE_WAKE_PHRASE"]
    del os.environ["ZAYN_VOICE_PRESENCE_TRANSCRIPT_PREVIEW_REQUIRED"]

def test_voice_presence_save_load():
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir) / "zayn_settings.json"
        
        # Mock settings path
        orig_path = ls.SETTINGS_PATH
        orig_dir = ls.SETTINGS_DIR
        ls.SETTINGS_PATH = tmp_path
        ls.SETTINGS_DIR = Path(tmpdir)
        
        try:
            settings = get_settings()
            settings["voice_presence"]["preferred_input_device_id"] = "test-device-456"
            settings["voice_presence"]["store_audio"] = True
            
            save_settings_file(settings)
            
            loaded = load_settings_file()
            assert "voice_presence" in loaded
            assert loaded["voice_presence"]["preferred_input_device_id"] == "test-device-456"
            
            active = get_settings()
            assert active["voice_presence"]["preferred_input_device_id"] == "test-device-456"
            assert active["voice_presence"]["store_audio"] is True
            print("test_voice_presence_save_load passed")
        finally:
            ls.SETTINGS_PATH = orig_path
            ls.SETTINGS_DIR = orig_dir

def test_old_settings_compatibility():
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir) / "zayn_settings.json"
        orig_path = ls.SETTINGS_PATH
        orig_dir = ls.SETTINGS_DIR
        ls.SETTINGS_PATH = tmp_path
        ls.SETTINGS_DIR = Path(tmpdir)
        
        try:
            # Write old settings without voice_presence
            old_settings = {"llm": {"provider": "openai"}}
            tmp_path.write_text(json.dumps(old_settings))
            
            # It shouldn't crash and should merge defaults
            active = get_settings()
            assert "voice_presence" in active
            assert active["voice_presence"]["mode"] == "push_to_talk"
            print("test_old_settings_compatibility passed")
        finally:
            ls.SETTINGS_PATH = orig_path
            ls.SETTINGS_DIR = orig_dir

if __name__ == "__main__":
    test_voice_presence_defaults()
    test_voice_presence_env_overrides()
    test_voice_presence_save_load()
    test_old_settings_compatibility()
