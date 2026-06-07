import unittest
import time
import json
from unittest.mock import patch, MagicMock
from engine.tts.cartesia_service import generate_benchmark_audio, PROVIDER_ID, PROVIDER_LABEL
from engine.tts.chatterbox_service import TTSGenerationError

class TestCartesiaTTSProviderCART1(unittest.TestCase):
    def setUp(self):
        self.settings = {
            "tts": {
                "provider": "cartesia",
                "azure_speech": {
                    "api_key": "azure-key",
                    "region": "eastus",
                    "voice": "azure-voice",
                    "output_format": "mp3"
                },
                "cartesia": {
                    "api_key": "cartesia-key",
                    "model_id": "sonic-english",
                    "voice_id": "cartesia-voice-id",
                    "output_format": "mp3",
                    "sample_rate": 44100
                }
            }
        }

    @patch("requests.post")
    def test_cartesia_successful_synthesis(self, mock_post):
        """Verify that Cartesia synthesis returns expected metadata and audio bytes."""
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.content = b"fake-mp3-content"
        mock_post.return_value = mock_response

        # Use unique text to avoid cache hits
        unique_text = f"Hello success {time.time()}"
        result = generate_benchmark_audio(
            text=unique_text,
            language="en",
            settings=self.settings
        )

        self.assertEqual(result["tts_provider"], PROVIDER_ID)
        self.assertEqual(result["voice"], "cartesia-voice-id")
        self.assertIn("mp3", result["filename"])
        self.assertFalse(result.get("cached", False))

    @patch("requests.post")
    def test_missing_api_key_raises_error(self, mock_post):
        """Verify that missing API key raises TTSGenerationError."""
        settings = json.loads(json.dumps(self.settings))
        settings["tts"]["cartesia"]["api_key"] = ""
        
        with self.assertRaises(TTSGenerationError) as cm:
            generate_benchmark_audio(
                text="Hello missing key",
                language="en",
                settings=settings
            )
        self.assertIn("Cartesia API key is missing", str(cm.exception))

    @patch("requests.post")
    def test_missing_voice_id_raises_error(self, mock_post):
        """Verify that missing voice ID raises TTSGenerationError."""
        settings = json.loads(json.dumps(self.settings))
        settings["tts"]["cartesia"]["voice_id"] = ""
        
        with self.assertRaises(TTSGenerationError) as cm:
            generate_benchmark_audio(
                text="Hello missing voice",
                language="en",
                settings=settings
            )
        self.assertIn("Cartesia Voice ID is missing", str(cm.exception))

    @patch("requests.post")
    def test_cartesia_auth_failure(self, mock_post):
        """Verify that 401 Unauthorized returns a helpful message."""
        mock_response = MagicMock()
        mock_response.status_code = 401
        mock_post.return_value = mock_response

        with self.assertRaises(TTSGenerationError) as cm:
            generate_benchmark_audio(
                text=f"Hello auth {time.time()}",
                language="en",
                settings=self.settings
            )
        self.assertIn("authentication failed", str(cm.exception).lower())

    @patch("requests.post")
    def test_cartesia_rate_limit(self, mock_post):
        """Verify that 429 Too Many Requests returns a helpful message."""
        mock_response = MagicMock()
        mock_response.status_code = 429
        mock_post.return_value = mock_response

        with self.assertRaises(TTSGenerationError) as cm:
            generate_benchmark_audio(
                text=f"Hello rate limit {time.time()}",
                language="en",
                settings=self.settings
            )
        self.assertIn("rate limit exceeded", str(cm.exception).lower())

if __name__ == "__main__":
    unittest.main()
