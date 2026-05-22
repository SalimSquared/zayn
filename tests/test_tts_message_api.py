"""Validation for assistant message TTS route wiring and safety."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name


def main() -> int:
    from fastapi.testclient import TestClient

    from engine.api.main import app
    from engine.api.routes import tts as tts_routes
    from engine.storage import audio_store, conversation_store, document_store

    checks: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        checks.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    document_id = "doc_message_tts"
    pdf_path = Path(_TEST_DATA_DIR.name) / "doc.pdf"
    json_path = Path(_TEST_DATA_DIR.name) / "doc.json"
    pdf_path.write_bytes(b"%PDF-1.4\n")
    json_path.write_text('{"document": {"page_count": 1}, "pages": [], "segments": []}', encoding="utf-8")
    document_store.add_manifest_entry(document_id, {
        "document_id": document_id,
        "original_filename": "doc.pdf",
        "stored_pdf_path": str(pdf_path),
        "extracted_json_path": str(json_path),
        "page_count": 1,
        "block_count": 0,
        "segment_count": 0,
        "parser": "pymupdf",
        "created_at": document_store.utc_now_iso(),
    })
    conv = conversation_store.create_conversation(document_id)
    user = conversation_store.append_message(document_id, conv["id"], role="user", content="Can you explain this?")
    assistant = conversation_store.append_message(document_id, conv["id"], role="assistant", content="Yes. This is a concise spoken response.")

    original_generate = tts_routes.generate_message_audio

    def fake_generate(conversation_id: str, message_id: str, text: str) -> dict:
        audio_store.ensure_message_dir()
        filename = audio_store.message_cache_filename(
            conversation_id=conversation_id,
            message_id=message_id,
            text=text,
            voice_profile_id="zayn",
            language="en",
            cfg_weight=0.0,
            exaggeration=0.0,
            provider="azure_speech",
            voice="en-GB-OllieMultilingualNeural",
        )
        path = audio_store.message_audio_path(filename)
        path.write_bytes(b"RIFF....WAVE")
        return {
            "voice_profile": "zayn",
            "tts_provider": "azure_speech",
            "voice": "en-GB-OllieMultilingualNeural",
            "language": "en",
            "filename": filename,
            "audio_path": audio_store.repo_relative(path),
            "cached": True,
            "duration_ms": 100,
            "timings": {
                "configured_device": "cloud",
                "resolved_device": "azure",
                "model_class": "AzureSpeech",
                "language": "en",
                "text_chars": len(text),
                "model_load_ms": 0,
                "generation_ms": 0,
                "save_ms": 0,
                "total_ms": 0,
                "audio_duration_ms": 100,
                "real_time_factor": None,
            },
        }

    try:
        tts_routes.generate_message_audio = fake_generate
        client = TestClient(app)
        paths = app.openapi()["paths"]
        check("message TTS route registered", "/tts/messages/{document_id}/{conversation_id}/{message_id}" in paths)
        check("message audio route registered", "/audio/messages/{audio_filename}" in paths)

        resp = client.post(f"/tts/messages/{document_id}/{conv['id']}/{user['id']}")
        check("user messages are rejected", resp.status_code == 400)

        resp = client.post(f"/tts/messages/{document_id}/{conv['id']}/{assistant['id']}")
        check("assistant message TTS succeeds", resp.status_code == 200)
        body = resp.json()
        check("assistant message TTS returns audio url", body.get("audio_url", "").startswith("http://"))
        check("assistant message TTS uses Azure provider", body.get("tts_provider") == "azure_speech")
        filename = body["audio_url"].rsplit("/", 1)[-1]
        resp = client.get(f"/audio/messages/{filename}")
        check("message audio can be served", resp.status_code == 200)

        check("message audio traversal is rejected", audio_store.resolve_message_file("../../secret.wav") is None)
    finally:
        tts_routes.generate_message_audio = original_generate

    failed = [name for name, ok in checks if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(checks)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(checks)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
