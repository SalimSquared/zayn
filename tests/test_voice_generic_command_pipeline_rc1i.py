import unittest
import json
from engine.assistant.router import route_ask_zayn, AskZaynRouterInput, build_context_bundle
from engine.assistant.action_planner import plan_action_sequence

class TestVoiceGenericCommandPipelineRC1I(unittest.TestCase):
    def setUp(self):
        self.context = {
            "activeSurface": "home",
            "activeDocumentTitle": None,
            "activeProjectTitle": None,
            "activeQuestion": None,
            "activeSourceTitle": None,
            "selectedPassageText": None,
            "activeSegmentText": None,
            "activeProjectId": None,
            "activeSegmentId": None,
            "conversationMemory": {
                "summary": "",
                "turnCount": 0,
                "mode": "ask",
                "state": "idle",
                "lastActionId": None,
                "lastPlanId": None,
                "studySession": None,
            },
            "taskContext": {
                "openTaskCount": 0,
                "dueTodayTaskCount": 0,
                "overdueTaskCount": 0,
                "nextTaskTitle": None,
            }
        }

    def test_generic_chitchat_fallback(self):
        """Verify that 'Hey, how's it going?' returns a deterministic local response."""
        input_data = AskZaynRouterInput(command="Hey, how's it going?", context=self.context)
        routed = route_ask_zayn(input_data)
        
        self.assertEqual(routed["confidence"], "high")
        self.assertIn("doing well", routed["assistantMessage"].lower())
        self.assertEqual(len(routed["actions"]), 1)
        self.assertEqual(routed["actions"][0]["id"], "assistant.answer_general")
        self.assertEqual(routed["actions"][0]["status"], "completed")
        self.assertIn("local-first assistant", routed["actions"][0]["resultMarkdown"])

    def test_capabilities_fallback(self):
        """Verify that 'What can you do?' returns a deterministic local response."""
        input_data = AskZaynRouterInput(command="What can you do?", context=self.context)
        routed = route_ask_zayn(input_data)
        
        self.assertEqual(routed["confidence"], "high")
        self.assertIn("research and learning assistant", routed["assistantMessage"].lower())
        self.assertEqual(len(routed["actions"]), 1)
        self.assertEqual(routed["actions"][0]["id"], "assistant.answer_general")
        self.assertIn("Summarize this source", routed["actions"][0]["resultMarkdown"])

    def test_unsupported_external_future(self):
        """Verify that 'Read my email' returns a future/blocked result."""
        input_data = AskZaynRouterInput(command="Read my email", context=self.context)
        routed = route_ask_zayn(input_data)
        
        self.assertEqual(len(routed["actions"]), 1)
        self.assertEqual(routed["actions"][0]["safetyClass"], "external_read_future")
        self.assertIn("Mail access is not connected", routed["assistantMessage"])

    def test_deterministic_local_action_still_works(self):
        """Verify that 'Open Reader' still routes correctly."""
        input_data = AskZaynRouterInput(command="Open Reader", context=self.context)
        routed = route_ask_zayn(input_data)
        
        self.assertEqual(routed["actions"][0]["id"], "nav.reader")
        self.assertEqual(routed["actions"][0]["status"], "ready")

    def test_generic_fallback_llm_path(self):
        """Verify that unknown complex phrases still use the general assistant path."""
        input_data = AskZaynRouterInput(command="What is the capital of France?", context=self.context)
        routed = route_ask_zayn(input_data)
        
        self.assertEqual(routed["actions"][0]["id"], "assistant.answer_general")
        self.assertEqual(routed["actions"][0]["status"], "ready")
        self.assertIn("Zayn Brain", routed["actions"][0]["label"])

if __name__ == "__main__":
    unittest.main()
