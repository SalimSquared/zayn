"""Tests for TTS provider status and safe short-text limits."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))

from fastapi.testclient import TestClient

from engine.api.main import app
from engine.api.routes.tts import MAX_BENCHMARK_TTS_CHARS


client = TestClient(app)


def test_tts_status_masks_microsoft_key():
    response = client.get("/tts/status")
    assert response.status_code == 200
    data = response.json()

    assert "azure_speech" in data
    assert "api_key" not in data["azure_speech"]
    assert "api_key_configured" in data["azure_speech"]


def test_benchmark_tts_rejects_too_long_text():
    response = client.post(
        "/tts/benchmark",
        json={
            "text": "x" * (MAX_BENCHMARK_TTS_CHARS + 1),
            "language": "en",
            "provider": "azure_speech",
            "voice_profile": "zayn",
        },
    )

    assert response.status_code == 400
    assert "too long" in response.json()["detail"]
