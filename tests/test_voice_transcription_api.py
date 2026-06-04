"""Practical validation for Phase I push-to-talk voice routes.

Run from repo root:

    python3.11 tests/test_voice_transcription_api.py
"""

from __future__ import annotations

import os
import sys
import tempfile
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

    from engine.api.main import app

    client = TestClient(app)
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    paths = app.openapi()["paths"]
    check("GET /voice/status is registered", "/voice/status" in paths)
    check("POST /voice/transcribe is registered", "/voice/transcribe" in paths)

    resp = client.get("/voice/status")
    check("voice status returns 200", resp.status_code == 200)
    if resp.status_code == 200:
        body = resp.json()
        check("voice status is unavailable without provider", body.get("status") == "unavailable")
        check("voice status does not fake provider", body.get("provider") == "not_configured")
        check("voice status requires transcript preview",
              body.get("safety", {}).get("transcript_preview_required") is True)
        check("voice status has no background listening",
              body.get("safety", {}).get("background_listening") is False)
        check("voice status has no wake word",
              body.get("safety", {}).get("wake_word_enabled") is False)
        check("voice status does not expose API keys",
              "api_key" not in str(body).lower() and "secret" not in str(body).lower())

    resp = client.post(
        "/voice/transcribe",
        files={"audio": ("empty.webm", b"", "audio/webm")},
        data={"source": "companion_push_to_talk", "surface": "reader", "duration_ms": "100"},
    )
    check("empty audio returns 400", resp.status_code == 400)

    resp = client.post(
        "/voice/transcribe",
        files={"audio": ("clip.txt", b"hello", "text/plain")},
        data={"source": "companion_push_to_talk", "surface": "reader", "duration_ms": "100"},
    )
    check("unsupported mime returns 400", resp.status_code == 400)

    resp = client.post(
        "/voice/transcribe",
        files={"audio": ("clip.webm", b"\x1aE\xdf\xa3fakewebm", "audio/webm")},
        data={"source": "companion_push_to_talk", "surface": "projects", "duration_ms": "1200"},
    )
    check("valid audio shape returns clean unavailable response", resp.status_code == 200)
    if resp.status_code == 200:
        body = resp.json()
        check("transcription does not fake text", body.get("text") == "")
        check("transcription reports missing provider", body.get("status") == "unavailable")
        check("transcription echoes safe source", body.get("source") == "companion_push_to_talk")
        check("transcription echoes surface", body.get("surface") == "projects")
        check("transcription response has user message", bool(body.get("user_message")))
        check("transcription response does not expose API keys",
              "api_key" not in str(body).lower() and "secret" not in str(body).lower())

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

