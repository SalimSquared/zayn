import unittest
import json
from engine.settings.local_settings import DEFAULT_SETTINGS

class TestSpokenFeedbackSIMP2(unittest.TestCase):
    def test_canonical_setting_exists(self):
        """Verify that spoken_feedback_enabled exists in default settings."""
        self.assertIn("voice_presence", DEFAULT_SETTINGS)
        self.assertIn("spoken_feedback_enabled", DEFAULT_SETTINGS["voice_presence"])
        self.assertTrue(DEFAULT_SETTINGS["voice_presence"]["spoken_feedback_enabled"])

    def test_legacy_settings_preserved(self):
        """Verify that legacy settings still exist for compatibility."""
        self.assertIn("spoken_progress_enabled", DEFAULT_SETTINGS["voice_presence"])
        self.assertIn("spoken_acknowledgements_enabled", DEFAULT_SETTINGS["voice_presence"])

if __name__ == "__main__":
    unittest.main()
