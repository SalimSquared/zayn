import unittest
from unittest.mock import patch, MagicMock
from engine.settings.local_settings import get_settings
from engine.voice.transcription import get_voice_status, transcribe_audio
from engine.voice.providers import TranscriptionRequest

class TestCartesiaPrimaryVoiceStackCART2A(unittest.TestCase):
    def setUp(self):
        self.settings = {
            "tts": {
                "provider": "azure_speech", # Legacy default
                "cartesia": {
                    "api_key": "shared-key",
                    "model_id": "sonic-3.5",
                    "voice_id": "7cf0e2b1-8daf-4fe4-89ad-f6039398f359"
                }
            },
            "voice_input": {
                "voice_transcription_provider": "none",
                "cartesia": {
                    "api_key": "", # Unset STT key
                    "model_id": "ink-2",
                    "language": "en"
                }
            }
        }

    def test_migration_prefers_cartesia_if_key_exists(self):
        """Verify that unset providers are migrated to Cartesia if a key exists."""
        from engine.settings.local_settings import get_settings as real_get_settings
        
        with patch("engine.settings.local_settings.load_settings_file") as mock_load, \
             patch("engine.settings.local_settings.os.environ", {}):
            # Simulate a file with a Cartesia key but no provider set
            mock_load.return_value = {
                "tts": {
                    "cartesia": {"api_key": "some-key"}
                }
            }
            settings = real_get_settings()
            
            self.assertEqual(settings["tts"]["provider"], "cartesia")
            self.assertEqual(settings["voice_input"]["voice_transcription_provider"], "cartesia")

    @patch("engine.settings.local_settings.get_settings")
    def test_cartesia_readiness_uses_shared_key(self, mock_get_settings):
        """Verify that get_voice_status reports Ready for Cartesia using the shared key."""
        mock_get_settings.return_value = self.settings
        self.settings["voice_input"]["voice_transcription_provider"] = "cartesia"
        
        status = get_voice_status()
        self.assertEqual(status["provider"], "cartesia")
        self.assertEqual(status["status"], "ready")
        self.assertIn("Cartesia Ink is ready", status["user_message"])

    @patch("engine.voice.cartesia_stt_provider.transcribe")
    @patch("engine.settings.local_settings.get_settings")
    def test_transcribe_passes_full_settings(self, mock_get_settings, mock_transcribe):
        """Verify that transcribe_audio passes the full settings object to Cartesia STT."""
        mock_get_settings.return_value = self.settings
        self.settings["voice_input"]["voice_transcription_provider"] = "cartesia"
        
        request = TranscriptionRequest(
            filename="test.wav",
            content_type="audio/wav",
            audio_bytes=b"fake",
            source="test",
            surface="test"
        )
        
        transcribe_audio(request)
        
        # Check that the second argument to transcribe is the full settings
        args, _ = mock_transcribe.call_args
        settings_passed = args[1]
        self.assertIn("tts", settings_passed)
        self.assertIn("voice_input", settings_passed)

if __name__ == "__main__":
    unittest.main()
