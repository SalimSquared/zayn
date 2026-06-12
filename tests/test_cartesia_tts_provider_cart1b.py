import unittest
import time
import json
from unittest.mock import patch, MagicMock
from engine.tts.cartesia_service import generate_benchmark_audio, PROVIDER_ID
from engine.tts.chatterbox_service import TTSGenerationError

class TestCartesiaTTSProviderCART1B(unittest.TestCase):
    def setUp(self):
        self.settings = {
            "tts": {
                "provider": "cartesia",
                "cartesia": {
                    "api_key": "cartesia-key",
                    "model_id": "sonic-3.5",
                    "voice_id": "7cf0e2b1-8daf-4fe4-89ad-f6039398f359",
                    "output_format": "wav",
                    "encoding": "pcm_s16le",
                    "sample_rate": 44100,
                    "speed": 1.0,
                    "volume": 1.0,
                    "api_version": "2026-03-01",
                    "pronunciation_dict_id": "pdict_wkVSuGo4hB75AcAukRhcJj",
                }
            }
        }

    @patch("requests.post")
    def test_cartesia_request_shape_alignment(self, mock_post):
        """Verify that the synthesis request matches Salim's chosen profile."""
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.content = b"fake-wav-content"
        mock_post.return_value = mock_response

        unique_text = f"Alignment check {time.time()}"
        result = generate_benchmark_audio(
            text=unique_text,
            language="en",
            settings=self.settings
        )

        # Verify headers
        args, kwargs = mock_post.call_args
        headers = kwargs["headers"]
        self.assertEqual(headers["Cartesia-Version"], "2026-03-01")
        self.assertEqual(headers["X-API-Key"], "cartesia-key")

        # Verify body
        payload = kwargs["json"]
        self.assertEqual(payload["model_id"], "sonic-3.5")
        self.assertEqual(payload["transcript"], unique_text)
        self.assertEqual(payload["voice"]["id"], "7cf0e2b1-8daf-4fe4-89ad-f6039398f359")
        self.assertEqual(payload["output_format"]["container"], "wav")
        self.assertEqual(payload["output_format"]["encoding"], "pcm_s16le")
        self.assertEqual(payload["output_format"]["sample_rate"], 44100)
        self.assertEqual(payload["generation_config"]["speed"], 1.0)
        self.assertEqual(payload["generation_config"]["volume"], 1.0)
        self.assertEqual(
            payload["pronunciation_dict_id"],
            "pdict_wkVSuGo4hB75AcAukRhcJj",
        )

        # Verify result metadata
        self.assertEqual(result["tts_provider"], PROVIDER_ID)
        self.assertIn("wav", result["filename"])
        self.assertFalse(result.get("cached", False))

    @patch("requests.post")
    def test_cartesia_custom_tuning(self, mock_post):
        """Verify that custom speed and volume are passed to Cartesia."""
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.content = b"fake-wav-content"
        mock_post.return_value = mock_response

        self.settings["tts"]["cartesia"]["speed"] = 1.5
        self.settings["tts"]["cartesia"]["volume"] = 0.8

        generate_benchmark_audio(
            text=f"Tuning check {time.time()}",
            language="en",
            settings=self.settings
        )

        payload = mock_post.call_args[1]["json"]
        self.assertEqual(payload["generation_config"]["speed"], 1.5)
        self.assertEqual(payload["generation_config"]["volume"], 0.8)

if __name__ == "__main__":
    unittest.main()
