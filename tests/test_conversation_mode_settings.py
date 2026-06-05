import json
import tempfile
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.settings.local_settings import get_settings
import engine.settings.local_settings as ls


def test_conversation_mode_defaults():
    settings = get_settings()
    conversation = settings["voice_presence"]["conversation_mode"]
    assert conversation["enabled"] is True
    assert conversation["default_mode"] == "single_turn"
    assert conversation["keep_listening_after_result"] is False
    assert conversation["max_turns_per_session"] == 8
    assert conversation["require_transcript_preview"] is True
    assert conversation["hands_free_read_only_enabled"] is False
    assert conversation["hands_free_review_countdown_ms"] == 3000
    assert conversation["hands_free_allowed_safety"] == ["read_only"]
    assert conversation["allow_read_only_auto_response"] is False
    assert conversation["allow_voice_confirmations_for_writes"] is False
    assert conversation["allow_external_actions_hands_free"] is False
    assert conversation["allow_settings_changes_hands_free"] is False
    print("test_conversation_mode_defaults passed")


def test_conversation_mode_locks_and_validation():
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir) / "zayn_settings.json"
        orig_path = ls.SETTINGS_PATH
        orig_dir = ls.SETTINGS_DIR
        ls.SETTINGS_PATH = tmp_path
        ls.SETTINGS_DIR = Path(tmpdir)

        try:
            tmp_path.write_text(json.dumps({
                "voice_presence": {
                    "transcript_preview_required": False,
                    "conversation_mode": {
                        "enabled": True,
                        "default_mode": "unsafe_mode",
                        "keep_listening_after_result": True,
                        "max_turns_per_session": 999,
                        "idle_timeout_ms": 1,
                        "followup_timeout_ms": 1,
                        "require_transcript_preview": False,
                        "hands_free_read_only_enabled": True,
                        "hands_free_review_countdown_ms": 999999,
                        "hands_free_allowed_safety": ["read_only", "local_write", "forbidden"],
                        "allow_read_only_auto_response": True,
                        "allow_voice_confirmations_for_writes": True,
                        "allow_external_actions_hands_free": True,
                        "allow_settings_changes_hands_free": True,
                    }
                }
            }))

            settings = get_settings()
            vp = settings["voice_presence"]
            conversation = vp["conversation_mode"]
            assert vp["transcript_preview_required"] is True
            assert conversation["default_mode"] == "single_turn"
            assert conversation["max_turns_per_session"] == 20
            assert conversation["idle_timeout_ms"] == 5000
            assert conversation["followup_timeout_ms"] == 3000
            assert conversation["require_transcript_preview"] is True
            assert conversation["hands_free_read_only_enabled"] is True
            assert conversation["hands_free_review_countdown_ms"] == 10000
            assert conversation["hands_free_allowed_safety"] == ["read_only"]
            assert conversation["allow_read_only_auto_response"] is False
            assert conversation["allow_voice_confirmations_for_writes"] is False
            assert conversation["allow_external_actions_hands_free"] is False
            assert conversation["allow_settings_changes_hands_free"] is False
            print("test_conversation_mode_locks_and_validation passed")
        finally:
            ls.SETTINGS_PATH = orig_path
            ls.SETTINGS_DIR = orig_dir


if __name__ == "__main__":
    test_conversation_mode_defaults()
    test_conversation_mode_locks_and_validation()
