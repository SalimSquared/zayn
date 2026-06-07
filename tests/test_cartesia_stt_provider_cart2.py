import unittest
from unittest.mock import patch, MagicMock
import json
from engine.voice.cartesia_stt_provider import transcribe, provider_status
from engine.voice.providers import TranscriptionRequest

class TestCartesiaSTTProviderCART2(unittest.TestCase):
    def setUp(self):
        self.settings = {
            "voice_input": {
                "voice_transcription_provider": "cartesia",
                "cartesia": {
                    "api_key": "cartesia-stt-key",
                    "model_id": "ink-2",
                    "language": "en"
                }
            },
            "tts": {
                "cartesia": {
                    "api_key": "cartesia-tts-key"
                }
            }
        }
        self.request = TranscriptionRequest(
            filename="test.webm",
            content_type="audio/webm",
            audio_bytes=b"fake-audio-content",
            duration_ms=1000
        )

    @patch("urllib.request.urlopen")
    def test_cartesia_successful_transcription(self, mock_urlopen):
        """Verify that Cartesia transcription returns expected metadata and text."""
        mock_response = MagicMock()
        mock_response.read.return_value = json.dumps({
            "text": "Hello world",
            "language": "en"
        }).encode("utf-8")
        mock_response.__enter__.return_value = mock_response
        mock_urlopen.return_value = mock_response

        result = transcribe(self.request, self.settings)

        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["text"], "Hello world")
        self.assertEqual(result["provider"], "cartesia")
        self.assertTrue(result["cloud"])

    def test_missing_api_key_raises_error(self):
        """Verify that missing API key raises TranscriptionError."""
        self.settings["voice_input"]["cartesia"]["api_key"] = ""
        self.settings["tts"]["cartesia"]["api_key"] = ""
        with self.assertRaises(Exception) as cm:
            transcribe(self.request, self.settings)
        self.assertIn("Add a Cartesia API key", str(cm.exception))

    @patch("urllib.request.urlopen")
    def test_cartesia_auth_failure(self, mock_urlopen):
        """Verify that 401 Unauthorized returns a helpful message."""
        import urllib.error
        mock_error = urllib.error.HTTPError(
            url="https://api.cartesia.ai/audio/transcriptions",
            code=401,
            msg="Unauthorized",
            hdrs={},
            fp=MagicMock()
        )
        mock_error.fp.read.return_value = b'{"message": "Invalid API Key"}'
        mock_urlopen.side_effect = mock_error

        with self.assertRaises(Exception) as cm:
            transcribe(self.request, self.settings)
        self.assertIn("rejected the transcription API key", str(cm.exception))

    def test_provider_status(self):
        """Verify that provider status correctly reports configuration."""
        status = provider_status(self.settings)
        self.assertEqual(status["provider"], "cartesia")
        self.assertTrue(status["configured"])
        self.assertEqual(status["status"], "ready")

        self.settings["voice_input"]["cartesia"]["api_key"] = ""
        self.settings["tts"]["cartesia"]["api_key"] = ""
        status = provider_status(self.settings)
        self.assertFalse(status["configured"])
        self.assertEqual(status["status"], "missing_key")

if __name__ == "__main__":
    unittest.main()
