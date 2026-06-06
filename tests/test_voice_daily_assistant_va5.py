import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.settings.local_settings import get_settings

def test_daily_assistant_safety_locks():
    settings = get_settings()
    voice = settings["voice_presence"]
    
    # Non-negotiable safety rules from GW-1 through GW-10
    assert voice["global_wake"]["no_command_buffering"] is True
    assert voice["global_wake"]["start_at_login"]["requires_explicit_global_wake_for_listening"] is True
    print("test_daily_assistant_safety_locks passed")

def test_daily_briefing_local_only():
    # Verify no external integrations were added to default backend settings
    # that could be accidentally used by the briefing engine.
    settings = get_settings()
    assert "calendar" not in settings
    assert "email" not in settings
    print("test_daily_briefing_local_only passed")

if __name__ == "__main__":
    test_daily_assistant_safety_locks()
    test_daily_briefing_local_only()
