"""Lightweight validation for Azure Speech provider configuration.

This test intentionally does not call Azure or synthesize real audio.
"""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    original_data_dir = os.environ.get("ZAYN_DATA_DIR")
    try:
        with tempfile.TemporaryDirectory() as tmp:
            os.environ["ZAYN_DATA_DIR"] = tmp

            from engine.settings.local_settings import get_settings
            from engine.storage import audio_store
            from engine.tts import azure_speech_service
            from engine.tts.service import selected_provider

            settings = get_settings()
            check("default TTS provider is Azure",
                  selected_provider(settings) == "azure_speech")
            check("default Azure voice is Ollie",
                  settings["tts"]["azure_speech"]["voice"]
                  == "en-GB-OllieMultilingualNeural")

            status = azure_speech_service.status(settings)
            check("Azure status reports missing key without secret leakage",
                  status["api_key_configured"] is False
                  and "api_key" not in status)

            filename = audio_store.segment_cache_filename(
                document_id="doc",
                segment_id="seg",
                text="Hello.",
                voice_profile_id="zayn",
                provider="azure_speech",
                voice="en-GB-OllieMultilingualNeural",
                language="en",
                cfg_weight=0.0,
                exaggeration=0.0,
            )
            check("Azure cache key includes provider",
                  "__azure_speech__" in filename)
            check("Azure cache key includes voice",
                  "__en-GB-OllieMultilingualNeural__" in filename)

            try:
                azure_speech_service.generate_benchmark_audio(
                    text="The morning was quiet.",
                    language="en",
                    settings=settings,
                )
                missing_key_ok = False
            except Exception as exc:  # noqa: BLE001
                missing_key_ok = (
                    "Azure Speech is selected but no API key is configured"
                    in str(exc)
                )
            check("missing Azure key raises helpful error", missing_key_ok)
    finally:
        if original_data_dir is None:
            os.environ.pop("ZAYN_DATA_DIR", None)
        else:
            os.environ["ZAYN_DATA_DIR"] = original_data_dir

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED - {len(failed)} of {len(results)} checks failed.")
        return 1
    print(f"VALIDATION PASSED - all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
