import unittest
from unittest.mock import patch, MagicMock
from engine.voice.transcription import get_voice_status, transcribe_audio
from engine.tts.service import selected_provider, generate_message_audio
from engine.voice.providers import TranscriptionRequest

class TestVoiceResetCartesiaOnly(unittest.TestCase):
    def setUp(self):
        self.settings = {
            "tts": {
                "provider": "azure_speech", # Legacy value in storage
                "cartesia": {
                    "api_key": "cartesia-key",
                    "model_id": "sonic-3.5",
                    "voice_id": "7cf0e2b1-8daf-4fe4-89ad-f6039398f359"
                }
            },
            "voice_input": {
                "voice_transcription_provider": "openai", # Legacy value
                "cartesia": {
                    "api_key": "",
                    "model_id": "ink-whisper",
                    "language": "en"
                }
            }
        }

    @patch("engine.settings.local_settings.get_settings")
    def test_provider_forced_to_cartesia(self, mock_get_settings):
        """Verify that backend always resolves to Cartesia regardless of saved legacy settings."""
        mock_get_settings.return_value = self.settings
        
        # Test STT status
        status = get_voice_status()
        self.assertEqual(status["provider"], "cartesia")
        self.assertEqual(status["provider_label"], "Cartesia Ink")
        
        # Test TTS selection
        self.assertEqual(selected_provider(), "cartesia")

    @patch("engine.voice.cartesia_stt_provider.transcribe")
    @patch("engine.settings.local_settings.get_settings")
    def test_transcribe_calls_cartesia_only(self, mock_get_settings, mock_transcribe):
        """Verify that transcription path only ever calls Cartesia."""
        mock_get_settings.return_value = self.settings
        request = TranscriptionRequest(
            filename="test.wav",
            content_type="audio/wav",
            audio_bytes=b"fake",
            source="test",
            surface="test"
        )
        
        transcribe_audio(request)
        mock_transcribe.assert_called_once()
        # Verify it passed the full settings to allow shared key fallback
        args, _ = mock_transcribe.call_args
        self.assertIn("tts", args[1])

    @patch("engine.tts.cartesia_service.generate_message_audio")
    @patch("engine.settings.local_settings.get_settings")
    def test_tts_calls_cartesia_only(self, mock_get_settings, mock_cartesia):
        """Verify that TTS path only ever calls Cartesia."""
        mock_get_settings.return_value = self.settings
        mock_cartesia.return_value = {"filename": "test.wav", "voice_profile": "zayn"}
        
        generate_message_audio("conv1", "msg1", "Hello")
        mock_cartesia.assert_called_once()

if __name__ == "__main__":
    unittest.main()
