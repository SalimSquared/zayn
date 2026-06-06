import json
import tempfile
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.settings.local_settings import get_settings
import engine.settings.local_settings as ls


def test_start_at_login_defaults():
    settings = get_settings()
    start_at_login = settings["voice_presence"]["global_wake"]["start_at_login"]
    assert start_at_login["enabled"] is False
    assert start_at_login["launch_mode"] == "menu_bar_only"
    assert start_at_login["requires_explicit_global_wake_for_listening"] is True
    print("test_start_at_login_defaults passed")


def test_start_at_login_validation():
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
                        "start_at_login": {
                            "enabled": True,
                            "launch_mode": "restore_window",
                            "requires_explicit_global_wake_for_listening": False
                        }
                    }
                }
            }))

            settings = get_settings()
            start_at_login = settings["voice_presence"]["global_wake"]["start_at_login"]
            assert start_at_login["enabled"] is True
            assert start_at_login["launch_mode"] == "restore_window"
            # Safety lock should force this to True
            assert start_at_login["requires_explicit_global_wake_for_listening"] is True
            print("test_start_at_login_validation passed")
        finally:
            ls.SETTINGS_PATH = orig_path
            ls.SETTINGS_DIR = orig_dir


if __name__ == "__main__":
    test_start_at_login_defaults()
    test_start_at_login_validation()
