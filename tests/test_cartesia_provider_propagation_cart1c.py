import unittest
from unittest.mock import patch, MagicMock
from engine.tts.service import generate_message_audio, generate_segment_audio, selected_provider
from engine.tts.chatterbox_service import TTSGenerationError

class TestCartesiaProviderPropagationCART1C(unittest.TestCase):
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
                    "model_id": "sonic-3.5",
                    "voice_id": "cartesia-voice-id",
                    "output_format": "wav",
                    "encoding": "pcm_s16le",
                    "sample_rate": 44100,
                    "speed": 1.0,
                    "volume": 1.0,
                    "api_version": "2026-03-01"
                }
            }
        }

    @patch("engine.tts.service.get_settings")
    def test_selected_provider_honors_settings(self, mock_get_settings):
        """Verify that selected_provider correctly reads the provider from settings."""
        mock_get_settings.return_value = self.settings
        self.assertEqual(selected_provider(), "cartesia")

        self.settings["tts"]["provider"] = "azure_speech"
        self.assertEqual(selected_provider(), "azure_speech")

        self.settings["tts"]["provider"] = "none"
        self.assertEqual(selected_provider(), "none")

    @patch("engine.tts.cartesia_service.generate_message_audio")
    @patch("engine.tts.azure_speech_service.generate_message_audio")
    @patch("engine.tts.service.get_settings")
    def test_generate_message_honors_provider(self, mock_get_settings, mock_azure, mock_cartesia):
        """Verify that generate_message_audio calls the correct provider service."""
        mock_get_settings.return_value = self.settings
        
        # Test Cartesia
        self.settings["tts"]["provider"] = "cartesia"
        generate_message_audio("conv1", "msg1", "Short text")
        mock_cartesia.assert_called_once()
        mock_azure.assert_not_called()
        
        mock_cartesia.reset_mock()
        mock_azure.reset_mock()
        
        # Test Azure
        self.settings["tts"]["provider"] = "azure_speech"
        generate_message_audio("conv1", "msg1", "Short text")
        mock_azure.assert_called_once()
        mock_cartesia.assert_not_called()

    @patch("engine.tts.service.get_settings")
    def test_none_provider_raises_error(self, mock_get_settings):
        """Verify that 'none' provider raises TTSGenerationError instead of falling back."""
        mock_get_settings.return_value = self.settings
        self.settings["tts"]["provider"] = "none"
        
        with self.assertRaises(TTSGenerationError) as cm:
            generate_message_audio("conv1", "msg1", "Hello")
        self.assertIn("disabled", str(cm.exception))

        with self.assertRaises(TTSGenerationError) as cm:
            generate_segment_audio("doc1", "seg1", "Hello")
        self.assertIn("disabled", str(cm.exception))

    @patch("engine.tts.cartesia_service.generate_message_audio")
    @patch("engine.tts.service.get_settings")
    def test_multi_chunk_message_honors_provider(self, mock_get_settings, mock_cartesia):
        """Verify that multiple chunks also use the selected provider."""
        mock_get_settings.return_value = self.settings
        self.settings["tts"]["provider"] = "cartesia"
        
        # Force chunking by using a long text with punctuation
        long_text = "This is a long sentence that should be chunked eventually. " * 500 # ~30000 chars
        
        mock_cartesia.return_value = {
            "voice_profile": "zayn",
            "tts_provider": "cartesia",
            "filename": "chunk.wav",
            "audio_path": "path/chunk.wav",
            "duration_ms": 1000,
            "timings": {}
        }
        
        # Mock WAV concatenation to avoid file operations
        import hashlib
        from pathlib import Path
        with patch("engine.tts.service._concatenate_wavs"), \
             patch("engine.storage.audio_store.message_audio_path") as mock_path:
            mock_path.return_value = MagicMock(exists=lambda: True)
            generate_message_audio("conv1", "msg1", long_text)
            
        # Should be called at least 3 times for ~10000 chars (10000 / 4500)
        self.assertGreater(mock_cartesia.call_count, 1)

if __name__ == "__main__":
    unittest.main()
