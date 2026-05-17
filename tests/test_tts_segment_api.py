"""Practical validation for the segment TTS endpoint.

Run from the repo root:

    python3.11 tests/test_tts_segment_api.py

This test is intentionally light: it does NOT trigger real Chatterbox audio
generation (model loading is heavy). It checks route wiring, error handling,
the path-traversal guard, deterministic cache filenames, and language routing.
Real audio generation is verified manually with curl — see engine/api/README.md.
"""

from __future__ import annotations

import sys
import os
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))


def main() -> int:
    try:
        from fastapi.testclient import TestClient
    except Exception as exc:  # noqa: BLE001
        print(f"Cannot import FastAPI TestClient: {exc}")
        print("Install the test dependency: pip3.11 install httpx")
        return 1

    tmp_ctx = tempfile.TemporaryDirectory()
    os.environ["ZAYN_DATA_DIR"] = tmp_ctx.name

    from engine.api.main import app
    from engine.storage import audio_store
    from engine.tts.chatterbox_service import detect_language

    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    client = TestClient(app)

    # --- route wiring (no model loading) ---
    paths = app.openapi()["paths"]
    check(
        "POST /tts/segments/{document_id}/{segment_id} is registered",
        "/tts/segments/{document_id}/{segment_id}" in paths,
    )
    check(
        "GET /audio/segments/{audio_filename} is registered",
        "/audio/segments/{audio_filename}" in paths,
    )
    check(
        "GET /voice/profiles/zayn/status is registered",
        "/voice/profiles/zayn/status" in paths,
    )
    check(
        "GET /tts/status is registered",
        "/tts/status" in paths,
    )
    check(
        "POST /tts/benchmark is registered",
        "/tts/benchmark" in paths,
    )
    check(
        "GET /audio/benchmarks/{audio_filename} is registered",
        "/audio/benchmarks/{audio_filename}" in paths,
    )
    resp = client.get("/tts/status")
    check("TTS status returns 200", resp.status_code == 200)
    if resp.status_code == 200:
        body = resp.json()
        check("TTS status reports Azure as the default provider",
              body.get("tts_provider") == "azure_speech"
              and body.get("resolved_device") == "azure")
        check("TTS status includes provider details",
              "azure_speech" in body and "providers" in body)
        check("TTS status includes voice profile readiness",
              "voice_profile_ready" in body and "voice_profile" in body)
    resp = client.get("/voice/profiles/zayn/status")
    check("voice profile status returns 200", resp.status_code == 200)
    if resp.status_code == 200:
        body = resp.json()
        check("voice profile status reports zayn",
              body.get("profile_id") == "zayn")
        check("voice profile status includes setup paths",
              bool(body.get("expected_english_reference"))
              and bool(body.get("expected_arabic_reference")))
        check("voice profile status reports canonical data dir",
              bool(body.get("data_dir")))
        check("voice profile status avoids target/debug",
              "target/debug" not in body.get("expected_english_reference", "")
              and "target/debug" not in body.get("expected_arabic_reference", ""))

    # --- error handling (returns before any model loading) ---
    resp = client.post("/tts/segments/doc_missing/seg_missing")
    check("TTS for unknown document returns 404", resp.status_code == 404)

    resp = client.post("/tts/benchmark", json={"text": ""})
    check("empty TTS benchmark returns 400", resp.status_code == 400)

    resp = client.post("/tts/benchmark", json={
        "text": "The morning was quiet.",
        "language": "fr",
        "voice_profile": "zayn",
    })
    check("invalid TTS benchmark language returns 400",
          resp.status_code == 400)

    resp = client.post("/tts/benchmark", json={
        "text": "The morning was quiet.",
        "language": "en",
        "provider": "azure_speech",
        "voice_profile": "zayn",
    })
    check("Azure benchmark without key returns 400", resp.status_code == 400)
    if resp.status_code == 400:
        check("Azure missing-key error is helpful",
              "Settings -> Zayn Voice" in resp.json().get("detail", ""))

    resp = client.get("/audio/segments/does_not_exist.wav")
    check("missing audio file returns 404", resp.status_code == 404)

    resp = client.get("/audio/benchmarks/does_not_exist.wav")
    check("missing benchmark audio file returns 404", resp.status_code == 404)

    # --- path-traversal guard ---
    check(
        "traversal filename is rejected",
        audio_store.resolve_segment_file("../../etc/passwd") is None,
    )
    check(
        "nested filename is rejected",
        audio_store.resolve_segment_file("sub/dir/file.wav") is None,
    )
    check(
        "unknown bare filename resolves to None",
        audio_store.resolve_segment_file("nope.wav") is None,
    )
    check(
        "benchmark traversal filename is rejected",
        audio_store.resolve_benchmark_file("../../etc/passwd") is None,
    )

    # --- deterministic cache filenames ---
    args = dict(
        document_id="doc_x", segment_id="p1_b1_s1", text="Hello there.",
        voice_profile_id="zayn", language="en",
    )
    name_a = audio_store.segment_cache_filename(
        **args, cfg_weight=0.5, exaggeration=0.5)
    name_b = audio_store.segment_cache_filename(
        **args, cfg_weight=0.5, exaggeration=0.5)
    name_c = audio_store.segment_cache_filename(
        **args, cfg_weight=0.0, exaggeration=0.5)
    check("same text + settings -> same cache filename", name_a == name_b)
    check("different cfg_weight -> different cache filename", name_a != name_c)
    check("cache filename has the expected shape",
          name_a.startswith("doc_x__p1_b1_s1__chatterbox__zayn__en__")
          and name_a.endswith(".wav"))
    azure_name = audio_store.segment_cache_filename(
        document_id="doc_x",
        segment_id="p1_b1_s1",
        text="Hello there.",
        voice_profile_id="zayn",
        provider="azure_speech",
        voice="en-GB-OllieMultilingualNeural",
        language="en",
        cfg_weight=0.0,
        exaggeration=0.0,
    )
    check("Azure cache filename includes provider and voice",
          "__azure_speech__en-GB-OllieMultilingualNeural__en__" in azure_name)
    bench_a = audio_store.benchmark_cache_filename(
        text="The morning was quiet.",
        voice_profile_id="zayn",
        language="en",
        cfg_weight=0.5,
        exaggeration=0.5,
    )
    bench_b = audio_store.benchmark_cache_filename(
        text="The morning was quiet.",
        voice_profile_id="zayn",
        language="en",
        cfg_weight=0.5,
        exaggeration=0.5,
    )
    check("benchmark cache filename is deterministic", bench_a == bench_b)
    check("benchmark cache filename has expected shape",
          bench_a.startswith("benchmark__chatterbox__zayn__en__")
          and bench_a.endswith(".wav"))

    # --- language routing ---
    check("Arabic text routes to 'ar'",
          detect_language("كان الصباح هادئًا، وكانت الشوارع تلمع.") == "ar")
    check("English text routes to 'en'",
          detect_language("The morning was quiet and calm.") == "en")
    check("single Arabic word routes to 'ar'",
          detect_language("الهجرة") == "ar")

    # --- device setting parsing ---
    old_device = os.environ.get("ZAYN_TTS_DEVICE")
    try:
        os.environ["ZAYN_TTS_DEVICE"] = "cpu"
        from engine.tts.chatterbox_service import configured_device, resolve_device

        check("ZAYN_TTS_DEVICE=cpu is honored",
              configured_device() == "cpu" and resolve_device("cpu") == "cpu")
        os.environ["ZAYN_TTS_DEVICE"] = "not-a-device"
        check("invalid ZAYN_TTS_DEVICE falls back to auto",
              configured_device() == "auto")
    finally:
        if old_device is None:
            os.environ.pop("ZAYN_TTS_DEVICE", None)
        else:
            os.environ["ZAYN_TTS_DEVICE"] = old_device

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} checks failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    print("Note: real audio generation is verified manually (see "
          "engine/api/README.md).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
