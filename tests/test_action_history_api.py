from __future__ import annotations

import tempfile
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from engine.storage import action_history_store


def configure_temp_store(tmp: Path) -> None:
    action_history_store.ACTIONS_DIR = tmp
    action_history_store.HISTORY_PATH = tmp / "action_history.json"
    action_history_store.PERMISSIONS_PATH = tmp / "action_permissions.json"


def test_default_permissions_and_locked_rules() -> None:
    with tempfile.TemporaryDirectory() as raw:
        configure_temp_store(Path(raw))
        permissions = action_history_store.get_permission_settings()
        assert permissions["readOnlyAutoRun"] is True
        assert permissions["voiceTranscriptRequiresPreview"] is True
        assert permissions["externalActionsEnabled"] is False
        assert permissions["storeFullVoiceTranscript"] is False
        assert action_history_store.locked_rules()


def test_locked_permissions_cannot_be_disabled() -> None:
    with tempfile.TemporaryDirectory() as raw:
        configure_temp_store(Path(raw))
        permissions = action_history_store.save_permission_settings({
            "voiceTranscriptRequiresPreview": False,
            "obsidianWritesRequireApply": False,
            "externalActionsEnabled": True,
            "storeFullVoiceTranscript": True,
            "readOnlyAutoRun": False,
        })
        assert permissions["voiceTranscriptRequiresPreview"] is True
        assert permissions["obsidianWritesRequireApply"] is True
        assert permissions["externalActionsEnabled"] is False
        assert permissions["storeFullVoiceTranscript"] is False
        assert permissions["readOnlyAutoRun"] is False


def test_history_append_redacts_truncates_and_clears() -> None:
    with tempfile.TemporaryDirectory() as raw:
        configure_temp_store(Path(raw))
        long_text = "summarize " + ("very long document " * 40)
        response = action_history_store.append_history({
            "planId": "plan_1",
            "actionId": "summarize_document",
            "actionTitle": "Summarize Document",
            "source": "typed",
            "surface": "reader",
            "safety": "read_only",
            "decision": "execute_now",
            "status": "succeeded",
            "summary": "Answered safely with sk-abc123456789SECRET",
            "userInputPreview": long_text,
            "resultPreview": "Bearer abc123456789SECRET",
            "createdAt": "2026-06-04T00:00:00+00:00",
            "requiresConfirmation": False,
        })
        assert response["stored"] is True
        records = action_history_store.list_history()
        assert len(records) == 1
        record = records[0]
        assert "sk-" not in record["summary"]
        assert "Bearer" not in record["resultPreview"]
        assert len(record["userInputPreview"]) <= action_history_store.MAX_TEXT_PREVIEW_CHARS + 3
        cleared = action_history_store.clear_history()
        assert cleared["cleared"] == 1
        assert action_history_store.list_history() == []


def test_history_respects_store_history_setting() -> None:
    with tempfile.TemporaryDirectory() as raw:
        configure_temp_store(Path(raw))
        action_history_store.save_permission_settings({"storeActionHistory": False})
        response = action_history_store.append_history({
            "planId": "plan_2",
            "actionId": "send_email_future",
            "actionTitle": "Email Future",
            "status": "future",
        })
        assert response["stored"] is False
        assert action_history_store.list_history() == []


if __name__ == "__main__":
    test_default_permissions_and_locked_rules()
    test_locked_permissions_cannot_be_disabled()
    test_history_append_redacts_truncates_and_clears()
    test_history_respects_store_history_setting()
    print("action history API tests passed")
