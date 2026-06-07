import unittest
from unittest.mock import patch, MagicMock
from engine.api.routes.tts import run_tts_benchmark, TtsBenchmarkRequest
from engine.tts.chatterbox_service import TTSGenerationError

class TestCartesiaTTSProviderCART1A(unittest.TestCase):
    def setUp(self):
        self.default_payload = {
            "text": "Zayn voice check.",
            "language": "en",
            "provider": "cartesia",
            "voice_profile": "zayn"
        }

    @patch("engine.api.routes.tts.generate_benchmark_audio")
    def test_benchmark_accepts_cartesia(self, mock_generate):
        """Verify that the benchmark route now accepts 'cartesia' as a provider."""
        mock_generate.return_value = {
            "voice_profile": "zayn",
            "tts_provider": "cartesia",
            "voice": "cartesia-voice-id",
            "language": "en",
            "cached": False,
            "audio_path": "path/to/audio",
            "filename": "file.mp3",
            "duration_ms": 1000,
            "timings": {"total_ms": 100}
        }

        payload = TtsBenchmarkRequest(**self.default_payload)
        response = run_tts_benchmark(payload)

        self.assertEqual(response["status"], "ok")
        self.assertEqual(response["tts_provider"], "cartesia")
        mock_generate.assert_called_once()

    def test_benchmark_rejects_invalid_provider(self):
        """Verify that invalid providers are still rejected with a helpful message."""
        payload = TtsBenchmarkRequest(**self.default_payload)
        payload.provider = "invalid_provider"

        with self.assertRaises(Exception) as cm:
            run_tts_benchmark(payload)
        
        # FastAPI HTTPException might be raised, but in unit tests it depends on how it's called
        # If calling the function directly, it raises HTTPException
        from fastapi import HTTPException
        self.assertIsInstance(cm.exception, HTTPException)
        self.assertEqual(cm.exception.status_code, 400)
        self.assertIn("Benchmark provider must be 'azure_speech', 'cartesia', or 'chatterbox'", cm.exception.detail)

    @patch("engine.api.routes.tts.generate_benchmark_audio")
    def test_benchmark_handles_azure_speech(self, mock_generate):
        """Verify that 'azure_speech' is still accepted."""
        mock_generate.return_value = {
            "voice_profile": "zayn",
            "tts_provider": "azure_speech",
            "voice": "azure-voice",
            "language": "en",
            "cached": False,
            "audio_path": "path/to/audio",
            "filename": "file.wav",
            "duration_ms": 1000,
            "timings": {"total_ms": 100}
        }

        payload = TtsBenchmarkRequest(**self.default_payload)
        payload.provider = "azure_speech"
        response = run_tts_benchmark(payload)

        self.assertEqual(response["status"], "ok")
        self.assertEqual(response["tts_provider"], "azure_speech")

if __name__ == "__main__":
    unittest.main()
