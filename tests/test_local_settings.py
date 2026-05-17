"""Tests for local settings module."""

import os
import json
import tempfile
from pathlib import Path
from unittest import mock

import sys
sys.path.insert(0, str(Path(__file__).parents[1]))

from engine.settings import local_settings

def test_settings_load_save():
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir) / "test_settings.json"
        
        with mock.patch("engine.settings.local_settings.SETTINGS_PATH", tmp_path):
            with mock.patch("engine.settings.local_settings.SETTINGS_DIR", Path(tmpdir)):
                
                # Should get defaults
                settings = local_settings.get_settings()
                assert settings["llm"]["provider"] == "anthropic"
                assert settings["tts"]["provider"] == "azure_speech"
                assert (
                    settings["tts"]["azure_speech"]["voice"]
                    == "en-GB-OllieMultilingualNeural"
                )
                
                # Save changes
                settings["llm"]["api_key"] = "secret_123"
                settings["exports"]["write_to_obsidian"] = True
                local_settings.save_settings_file(settings)
                
                # Load again
                new_settings = local_settings.get_settings()
                assert new_settings["llm"]["api_key"] == "secret_123"
                assert new_settings["exports"]["write_to_obsidian"] is True
                
                # Check public settings mask API key
                pub = local_settings.get_public_settings()
                assert "api_key" not in pub["llm"]
                assert pub["llm"]["api_key_configured"] is True
                assert "api_key" not in pub["tts"]["azure_speech"]
                assert pub["tts"]["azure_speech"]["api_key_configured"] is False

def test_settings_env_override():
    with mock.patch.dict(os.environ, {
        "ZAYN_LLM_PROVIDER": "env-provider",
        "ZAYN_LLM_API_KEY": "env-key",
        "ZAYN_TTS_PROVIDER": "chatterbox",
        "ZAYN_AZURE_SPEECH_KEY": "azure-key",
        "ZAYN_AZURE_SPEECH_REGION": "eastus2",
    }):
        settings = local_settings.get_settings()
        assert settings["llm"]["provider"] == "env-provider"
        assert settings["llm"]["api_key"] == "env-key"
        assert settings["tts"]["provider"] == "chatterbox"
        assert settings["tts"]["azure_speech"]["api_key"] == "azure-key"
        assert settings["tts"]["azure_speech"]["region"] == "eastus2"

def main() -> int:
    print("Running local settings tests...")
    test_settings_load_save()
    test_settings_env_override()
    print("  PASS  all local settings tests.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
