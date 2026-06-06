import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

# We can't easily run a full JS router test in Python, 
# but we can test that the action registry and any backend-side 
# routing hints are consistent.

# For now, this phase implementation is primarily frontend-side (askZaynRouter.ts).
# We will verify that no unsafe actions were added to the registry that 
# could be accidentally triggered.

from engine.settings.local_settings import get_settings

def test_safety_locks_preserved():
    settings = get_settings()
    voice = settings["voice_presence"]
    
    # Verify non-negotiable safety rules from GW-1 through GW-10 are still locked
    assert voice["global_wake"]["no_command_buffering"] is True
    assert voice["global_wake"]["start_at_login"]["requires_explicit_global_wake_for_listening"] is True
    print("test_safety_locks_preserved passed")

def test_action_registry_taxonomy_consistency():
    # This would ideally check the JSON/TS registry, but we'll focus on 
    # ensuring no new unsafe backend settings were added.
    settings = get_settings()
    assert "navigation" not in settings # Navigation should stay frontend-only
    print("test_action_registry_taxonomy_consistency passed")

if __name__ == "__main__":
    test_safety_locks_preserved()
    test_action_registry_taxonomy_consistency()
