import json
import sys
from pathlib import Path
import os

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.settings.local_settings import get_settings
from engine.tts.azure_speech_service import DEFAULT_OUTPUT_FORMAT
from engine.storage.audio_store import segment_cache_filename, _extension_for_format

def test_azure_default_format_is_mp3():
    assert "mp3" in DEFAULT_OUTPUT_FORMAT
    print("test_azure_default_format_is_mp3 passed")

def test_audio_store_extensions():
    assert _extension_for_format("audio-16khz-32kbitrate-mono-mp3") == "mp3"
    assert _extension_for_format("riff-24khz-16bit-mono-pcm") == "wav"
    
    filename = segment_cache_filename(
        document_id="doc1",
        segment_id="seg1",
        text="hello",
        voice_profile_id="zayn",
        language="en",
        cfg_weight=0,
        exaggeration=0,
        output_format="audio-16khz-32kbitrate-mono-mp3"
    )
    assert filename.endswith(".mp3")
    print("test_audio_store_extensions passed")

if __name__ == "__main__":
    test_azure_default_format_is_mp3()
    test_audio_store_extensions()
