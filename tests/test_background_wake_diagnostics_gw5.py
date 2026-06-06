import json
import tempfile
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.settings.local_settings import get_settings
import engine.settings.local_settings as ls


def test_global_wake_defaults():
    settings = get_settings()
    global_wake = settings["voice_presence"]["global_wake"]
    assert global_wake["enabled"] is False
    assert global_wake["pause_when_speaking"] is True
    assert global_wake["keep_app_alive_in_menu_bar"] is False
    assert global_wake["show_menu_bar_status"] is True
    assert global_wake["start_at_login"]["enabled"] is False
    assert global_wake["no_command_buffering"] is True
    print("test_global_wake_defaults passed")


def test_global_wake_validation():
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir) / "zayn_settings.json"
        orig_path = ls.SETTINGS_PATH
        orig_dir = ls.SETTINGS_DIR
        ls.SETTINGS_PATH = tmp_path
        ls.SETTINGS_DIR = Path(tmpdir)

        try:
            tmp_path.write_text(json.dumps({
                "voice_presence": {
                    "global_wake": {
                        "enabled": True,
                        "pause_when_speaking": False,
                        "keep_app_alive_in_menu_bar": True,
                        "show_menu_bar_status": False,
                        "start_at_login": {
                            "enabled": True,
                            "launch_mode": "restore_window",
                            "requires_explicit_global_wake_for_listening": False
                        },
                        "no_command_buffering": False
                    }
                }
            }))

            settings = get_settings()
            global_wake = settings["voice_presence"]["global_wake"]
            assert global_wake["enabled"] is True
            assert global_wake["pause_when_speaking"] is False
            assert global_wake["keep_app_alive_in_menu_bar"] is True
            assert global_wake["show_menu_bar_status"] is False
            # start_at_login and no_command_buffering should be forced by the code
            assert global_wake["start_at_login"]["requires_explicit_global_wake_for_listening"] is True
            assert global_wake["no_command_buffering"] is True
            
            # Check model type reporting logic
            # This is hard to test here as it requires real files, but we can verify the schema
            print("test_global_wake_validation passed")
        finally:
            ls.SETTINGS_PATH = orig_path
            ls.SETTINGS_DIR = orig_dir


def test_diagnostics_safety():
    # Diagnostics should not exist in LocalSettings, they are frontend-only/transient
    settings = get_settings()
    assert "diagnostics" not in settings["voice_presence"]
    print("test_diagnostics_safety passed")


if __name__ == "__main__":
    test_global_wake_defaults()
    test_global_wake_validation()
    test_diagnostics_safety()
