"""Tests for settings API endpoints."""

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))

import json
import tempfile
from unittest import mock
from fastapi.testclient import TestClient

from engine.api.main import app

client = TestClient(app)

def test_settings_api():
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir) / "zayn_settings.json"
        
        with mock.patch("engine.settings.local_settings.SETTINGS_PATH", tmp_path):
            with mock.patch("engine.settings.local_settings.SETTINGS_DIR", Path(tmpdir)):
                
                # GET returns defaults
                resp = client.get("/settings")
                assert resp.status_code == 200
                data = resp.json()
                assert "api_key" not in data["llm"]
                assert data["tts"]["provider"] == "azure_speech"
                assert "api_key" not in data["tts"]["azure_speech"]
                
                # POST updates
                resp = client.post("/settings", json={
                    "llm": {"provider": "test-provider", "api_key": "secret"},
                    "tts": {
                        "provider": "azure_speech",
                        "azure_speech": {
                            "api_key": "azure-secret",
                            "region": "eastus2",
                            "voice": "en-GB-OllieMultilingualNeural",
                        },
                    },
                })
                assert resp.status_code == 200
                data = resp.json()
                assert data["llm"]["provider"] == "test-provider"
                assert data["llm"]["api_key_configured"] is True
                assert "api_key" not in data["llm"]
                assert data["tts"]["azure_speech"]["api_key_configured"] is True
                assert data["tts"]["azure_speech"]["region"] == "eastus2"
                assert "api_key" not in data["tts"]["azure_speech"]

def test_settings_exports():
    resp = client.post("/settings/test-export-path")
    # By default tests shouldn't hit real filesystem or if they do it should be isolated,
    # but the API endpoint exists and returns 200 ok if data/exports/markdown is writable
    assert resp.status_code == 200

def main() -> int:
    print("Running settings API tests...")
    test_settings_api()
    test_settings_exports()
    print("  PASS  all settings API tests.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
