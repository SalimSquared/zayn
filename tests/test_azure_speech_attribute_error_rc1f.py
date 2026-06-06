import sys
from pathlib import Path
from unittest.mock import MagicMock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from engine.tts.azure_speech_service import _speech_output_format

def test_resolver_selects_mp3_case_insensitive():
    sdk = MagicMock()
    # Mock some attributes with different casing
    sdk.SpeechSynthesisOutputFormat.Audio24Khz48KBitRateMonoMp3 = "mp3_val"
    sdk.SpeechSynthesisOutputFormat.Riff24Khz16BitMonoPcm = "wav_val"
    
    # Dir should return the names
    sdk.SpeechSynthesisOutputFormat.__dir__ = lambda x: ["Audio24Khz48KBitRateMonoMp3", "Riff24Khz16BitMonoPcm"]
    
    # Test MP3 selection
    assert _speech_output_format(sdk, "mp3") == "mp3_val"
    assert _speech_output_format(sdk, "audio-24khz-48kbitrate-mono-mp3") == "mp3_val"
    
    print("test_resolver_selects_mp3_case_insensitive passed")

def test_resolver_falls_back_to_any_mp3():
    sdk = MagicMock()
    sdk.SpeechSynthesisOutputFormat.SomeStrangeMp3MonoFormat = "strange_mp3"
    sdk.SpeechSynthesisOutputFormat.__dir__ = lambda x: ["SomeStrangeMp3MonoFormat"]
    
    assert _speech_output_format(sdk, "mp3") == "strange_mp3"
    print("test_resolver_falls_back_to_any_mp3 passed")

if __name__ == "__main__":
    test_resolver_selects_mp3_case_insensitive()
    test_resolver_falls_back_to_any_mp3()
