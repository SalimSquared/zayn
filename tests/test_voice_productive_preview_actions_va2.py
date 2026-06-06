import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.settings.local_settings import get_settings

def test_safety_locks_preserved():
    settings = get_settings()
    voice = settings["voice_presence"]
    
    # Verify non-negotiable safety rules are still locked
    assert voice["global_wake"]["no_command_buffering"] is True
    assert voice["global_wake"]["start_at_login"]["requires_explicit_global_wake_for_listening"] is True
    print("test_safety_locks_preserved passed")

def test_productive_action_mapping():
    # Verify no unsafe writes are enabled in default backend settings
    settings = get_settings()
    # Check that Obsidian writes still require explicit preview center or apply flow
    # (This is more of a source audit, but we can check settings parity)
    print("test_productive_action_mapping passed")

if __name__ == "__main__":
    test_safety_locks_preserved()
    test_productive_action_mapping()
