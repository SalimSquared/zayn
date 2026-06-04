"""Practical validation for push-to-talk voice transcription routes.

Run from repo root:

    python3.11 tests/test_voice_transcription_api.py
"""

from __future__ import annotations

import os
import json
import sys
import tempfile
import urllib.error
from pathlib import Path


REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))


def main() -> int:
    try:
        from fastapi.testclient import TestClient
    except Exception as exc:  # noqa: BLE001
        print(f"Cannot import FastAPI TestClient: {exc}")
        return 1

    tmp_ctx = tempfile.TemporaryDirectory()
    os.environ["ZAYN_DATA_DIR"] = tmp_ctx.name
    for key in ["OPENAI_API_KEY", "OPENAI_TRANSCRIPTION_API_KEY", "ZAYN_OPENAI_TRANSCRIPTION_API_KEY"]:
        os.environ.pop(key, None)

    from engine.api.main import app
    from engine.settings.local_settings import save_settings_file
    from engine.voice.context_pack import build_voice_context_prompt
    import engine.voice.openai_provider as openai_provider

    client = TestClient(app)
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    def configure_voice(**voice_input: object) -> None:
        save_settings_file({"voice_input": voice_input})

    def post_audio(
        audio: bytes = b"\x1aE\xdf\xa3fakewebm",
        mime: str = "audio/webm",
        duration_ms: int = 1200,
        context: str | None = None,
    ):
        data = {
            "source": "companion_push_to_talk",
            "surface": "reader",
            "duration_ms": str(duration_ms),
            "mime_type": mime,
        }
        if context is not None:
            data["context_json"] = context
        return client.post(
            "/voice/transcribe",
            files={"audio": ("clip.webm", audio, mime)},
            data=data,
        )

    paths = app.openapi()["paths"]
    check("GET /voice/status is registered", "/voice/status" in paths)
    check("GET /voice/providers is registered", "/voice/providers" in paths)
    check("POST /voice/transcribe is registered", "/voice/transcribe" in paths)

    configure_voice(voice_transcription_provider="none")
    resp = client.get("/voice/status")
    check("voice status returns 200", resp.status_code == 200)
    if resp.status_code == 200:
        body = resp.json()
        check("no provider status is unavailable", body.get("status") == "unavailable")
        check("no provider id is none", body.get("provider") == "none")
        check("status requires transcript preview",
              body.get("safety", {}).get("transcript_preview_required") is True)
        check("status has no background listening",
              body.get("safety", {}).get("background_listening") is False)
        check("status has no wake word",
              body.get("safety", {}).get("wake_word_enabled") is False)
        check("status does not expose API keys",
              "api_key" not in str(body).lower() and "secret" not in str(body).lower())

    resp = post_audio()
    check("transcribe with no provider returns 200 unavailable", resp.status_code == 200)
    if resp.status_code == 200:
        body = resp.json()
        check("no-provider transcription does not fake text", body.get("text") == "")
        check("no-provider transcription is unavailable", body.get("status") == "unavailable")

    configure_voice(
        voice_transcription_provider="openai",
        openai_transcription_api_key="",
        openai_transcription_model="gpt-4o-transcribe",
        openai_transcription_prompt_enabled=True,
        voice_transcription_max_duration_seconds=90,
    )
    resp = client.get("/voice/status")
    body = resp.json()
    check("OpenAI without key returns missing_key", body.get("status") == "missing_key")
    check("OpenAI missing-key status does not leak key",
          "api_key" not in str(body).lower() and "secret" not in str(body).lower())
    resp = post_audio()
    check("OpenAI transcribe with missing key returns 400", resp.status_code == 400)
    check("OpenAI missing key error code is clean",
          resp.json().get("detail", {}).get("error_code") == "openai_missing_key")

    configure_voice(
        voice_transcription_provider="openai",
        openai_transcription_api_key="fake_openai_key",
        openai_transcription_model="gpt-4o-transcribe",
        openai_transcription_prompt_enabled=True,
        voice_transcription_language="en",
        voice_transcription_max_duration_seconds=90,
        voice_transcription_store_audio=False,
        voice_transcription_show_provider_badge=True,
    )
    resp = client.get("/voice/status")
    body = resp.json()
    check("OpenAI with key returns ready", body.get("status") == "ready")
    check("OpenAI ready status includes model", body.get("model") == "gpt-4o-transcribe")
    check("OpenAI ready status does not leak key",
          "fake_openai_key" not in str(body) and "api_key" not in str(body).lower())

    check("OpenAI rejects empty audio", post_audio(audio=b"").status_code == 400)
    check("OpenAI rejects unsupported MIME", post_audio(audio=b"hello", mime="text/plain").status_code == 400)
    check("OpenAI enforces duration cap", post_audio(duration_ms=91000).status_code == 400)
    check("OpenAI enforces size cap", post_audio(audio=b"x" * (26 * 1024 * 1024)).status_code == 400)

    original_post = openai_provider._post_openai_transcription

    def fake_success(api_key: str, fields: dict, filename: str, content_type: str, data: bytes, timeout_seconds: int = 60) -> dict:
        check("OpenAI call uses configured key", api_key == "fake_openai_key")
        check("OpenAI call includes model", fields.get("model") == "gpt-4o-transcribe")
        check("OpenAI call includes language", fields.get("language") == "en")
        check("OpenAI call includes bounded prompt", "Zayn" in fields.get("prompt", "") and len(fields.get("prompt", "")) <= 1600)
        check("OpenAI call sends audio bytes", bool(data))
        return {"text": "add task email professor", "language": "en"}

    openai_provider._post_openai_transcription = fake_success
    resp = post_audio(context='{"activeSurface":"tasks","selectedPassageText":"' + ("private-ish " * 200) + '"}')
    check("OpenAI mocked success returns 200", resp.status_code == 200)
    if resp.status_code == 200:
        body = resp.json()
        check("OpenAI success maps text", body.get("text") == "add task email professor")
        check("OpenAI success maps provider", body.get("provider") == "openai")
        check("OpenAI success maps status", body.get("status") == "completed")
        check("OpenAI response does not leak key",
              "fake_openai_key" not in str(body) and "authorization" not in str(body).lower())

    def fake_unauthorized(api_key: str, fields: dict, filename: str, content_type: str, data: bytes, timeout_seconds: int = 60) -> dict:
        raise urllib.error.HTTPError(openai_provider.OPENAI_TRANSCRIPTION_URL, 401, "Unauthorized", {}, None)

    openai_provider._post_openai_transcription = fake_unauthorized
    resp = post_audio()
    check("OpenAI 401 maps to 400", resp.status_code == 400)
    check("OpenAI 401 maps to unauthorized code",
          resp.json().get("detail", {}).get("error_code") == "openai_unauthorized")

    def fake_rate_limited(api_key: str, fields: dict, filename: str, content_type: str, data: bytes, timeout_seconds: int = 60) -> dict:
        raise urllib.error.HTTPError(openai_provider.OPENAI_TRANSCRIPTION_URL, 429, "Rate limited", {}, None)

    openai_provider._post_openai_transcription = fake_rate_limited
    resp = post_audio()
    check("OpenAI 429 maps to 400", resp.status_code == 400)
    check("OpenAI 429 maps to rate-limit code",
          resp.json().get("detail", {}).get("error_code") == "openai_rate_limited")

    def fake_timeout(api_key: str, fields: dict, filename: str, content_type: str, data: bytes, timeout_seconds: int = 30) -> dict:
        raise TimeoutError("timed out")

    openai_provider._post_openai_transcription = fake_timeout
    resp = post_audio()
    check("OpenAI timeout maps to 400", resp.status_code == 400)
    check("OpenAI timeout maps to clean code",
          resp.json().get("detail", {}).get("error_code") == "openai_timeout")

    def fake_invalid_json(api_key: str, fields: dict, filename: str, content_type: str, data: bytes, timeout_seconds: int = 30) -> dict:
        raise json.JSONDecodeError("bad json", "", 0)

    openai_provider._post_openai_transcription = fake_invalid_json
    resp = post_audio()
    check("OpenAI invalid JSON maps to 400", resp.status_code == 400)
    check("OpenAI invalid JSON maps to clean code",
          resp.json().get("detail", {}).get("error_code") == "openai_invalid_response")

    def fake_empty_text(api_key: str, fields: dict, filename: str, content_type: str, data: bytes, timeout_seconds: int = 30) -> dict:
        return {"text": "   "}

    openai_provider._post_openai_transcription = fake_empty_text
    resp = post_audio()
    check("OpenAI empty transcript returns 200", resp.status_code == 200)
    if resp.status_code == 200:
        body = resp.json()
        check("OpenAI empty transcript is clean error status", body.get("status") == "error")
        check("OpenAI empty transcript has clean code", body.get("error_code") == "openai_empty_transcript")
        check("OpenAI empty transcript does not leak key",
              "fake_openai_key" not in str(body) and "authorization" not in str(body).lower())
    openai_provider._post_openai_transcription = original_post

    prompt = build_voice_context_prompt({
        "activeSurface": "reader",
        "activeDocumentTitle": "A Very Useful Document",
        "selectedPassageText": "x" * 5000,
    }, {"openai_transcription_prompt_enabled": True})
    check("context prompt is bounded", bool(prompt) and len(prompt or "") <= 1600)
    check("context prompt includes lexicon", "Maliki" in (prompt or "") and "Obsidian" in (prompt or ""))

    tmp_ctx.cleanup()
    failed = [name for name, ok in results if not ok]
    if failed:
        print("\nFailed checks:")
        for name in failed:
            print(f"  - {name}")
        return 1
    print("\nAll voice transcription API checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
