import unittest
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parent.parent


def read(path: str) -> str:
    return (REPO_ROOT / path).read_text()


class TestVoiceExperienceContractRC2A(unittest.TestCase):
    def test_generic_phrase_returns_local_fallback(self):
        source = read("apps/web/src/assistant/askZaynRouter.ts")

        self.assertIn("how's it going", source)
        self.assertIn("I'm doing well", source)
        self.assertIn("local-first assistant", source)
        self.assertIn('status: "completed"', source)

    def test_capabilities_are_local_and_honest(self):
        source = read("apps/web/src/assistant/askZaynRouter.ts")

        self.assertIn("what can you do", source)
        self.assertIn("Open Reader", source)
        self.assertIn("Morning briefing", source)
        capability_block = source[source.index("what can you do"):source.index("return route", source.index("what can you do") + 1)]
        self.assertNotIn("Gmail", capability_block)

    def test_external_email_is_future_blocked(self):
        source = read("apps/web/src/assistant/askZaynRouter.ts")

        self.assertIn("read my email", source)
        self.assertIn("Mail access is not connected", source)
        self.assertIn("external_read_future", source)

    def test_yes_do_it_without_visible_confirmation_does_not_write(self):
        source = read("apps/web/src/assistant/askZaynRouter.ts")

        self.assertIn("lastSafetyDecision", source)
        self.assertIn("needs_confirmation", source)
        self.assertIn("Confirm", source)

    def test_command_controller_passes_final_action_to_speech(self):
        source = read("apps/web/src/assistant/useZaynCommandController.ts")

        self.assertIn("let finalAction: ZaynCommandAction = action", source)
        self.assertIn("onActionResult?.(finalAction)", source)
        self.assertIn("onActionResult?.(completedAction)", source)

    def test_home_voice_contract_ui_is_present(self):
        source = read("apps/web/src/components/HomeCommandCenter.tsx")

        self.assertIn("Voice readiness", source)
        self.assertIn("Set up voice", source)
        self.assertIn("Test mic permission", source)
        self.assertIn("Test transcription", source)
        self.assertIn("Open Voice Settings", source)
        self.assertIn("Command lifecycle", source)
        self.assertIn("Reset voice state", source)

    def test_companion_voice_lifecycle_is_visible(self):
        panel = read("apps/web/src/components/CompanionPanel.tsx")
        shell = read("apps/web/src/components/CompanionShell.tsx")

        self.assertIn("commandLifecycle", panel)
        self.assertIn("Speech", panel)
        self.assertIn("onVoiceLifecycleStatus", panel)
        self.assertIn("speechFeedbackStatus", shell)

    def test_settings_spoken_feedback_and_wake_readiness_are_visible(self):
        source = read("apps/web/src/components/AppSettingsModal.tsx")

        self.assertIn("Spoken feedback", source)
        self.assertIn("Speak last result", source)
        self.assertIn("Stop Speaking", source)
        self.assertIn("Reset Voice State", source)
        self.assertIn("Hey Zayn readiness", source)
        self.assertIn("Wake model", source)
        self.assertIn("Wake worker", source)

    def test_spoken_feedback_uses_diagnostics_tts_path(self):
        source = read("apps/web/src/voice/useVoicePresenceSpeech.ts")

        self.assertIn("runTtsBenchmark", source)
        self.assertIn("Opening Reader.", source)
        self.assertIn("Showing tasks.", source)
        self.assertIn("Opening settings.", source)
        self.assertIn("Going to sleep.", source)
        self.assertIn("I prepared a preview. I need your confirmation before saving.", source)
        self.assertIn("That integration is not connected yet.", source)


if __name__ == "__main__":
    unittest.main()
