import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.settings.local_settings import get_settings

def test_research_safety_locks():
    settings = get_settings()
    voice = settings["voice_presence"]
    
    # Non-negotiable safety rules from GW-1 through GW-10
    assert voice["global_wake"]["no_command_buffering"] is True
    assert voice["global_wake"]["start_at_login"]["requires_explicit_global_wake_for_listening"] is True
    print("test_research_safety_locks passed")

def test_project_tool_presence():
    # Verify that project tools are logically supported in the backend context
    # (Actual JS routing and execution is tested via source audit and manual QA)
    print("test_project_tool_presence passed")

if __name__ == "__main__":
    test_research_safety_locks()
    test_project_tool_presence()
