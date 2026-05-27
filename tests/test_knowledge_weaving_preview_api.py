"""Knowledge Weaving preview/apply API tests with mocked DeepSeek."""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path
from unittest import mock

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).parents[1]))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.api.main import app  # noqa: E402

client = TestClient(app)


def _settings(vault: Path) -> dict:
    return {
        "exports": {"obsidian_vault_path": str(vault), "write_to_obsidian": True},
        "knowledge_weaving": {
            "enabled": True,
            "deepseek_api_key": "test-key",
            "deepseek_base_url": "https://api.deepseek.com/v1",
            "deepseek_model": "deepseek-chat",
            "temperature": 0.2,
        },
    }


async def _fake_deepseek(system_prompt: str, user_prompt: str) -> dict:
    assert "Knowledge Weaver" in system_prompt
    return {
        "note_type": "source_glossary",
        "note_type_reason": "The material explains source-specific terms.",
        "title": "Glossary for scholarly persecution in early Muslim polities",
        "destination": {
            "scope": "document",
            "folder": "Glossaries",
            "path": "Documents/Test Source/Glossaries/Glossary for scholarly persecution in early Muslim polities.md",
        },
        "source": {"document_title": "Test Source", "segment_ids": []},
        "existing_links_used": [],
        "new_link_suggestions": [{"title": "Mihna as political theology", "suggested_type": "claim", "reason": "Useful follow-up"}],
        "markdown": "# Glossary for scholarly persecution\n\n## Qaḍāʾ\n\nJudgeship.\n\nAnything else you want unpacked from the passage?",
        "source_note_updates": [{"target": "Source.md", "managed_section": "Notes Created From This Source", "operation": "append_link", "content": "- [[Glossary for scholarly persecution in early Muslim polities]]"}],
        "reading_map_updates": [],
        "warnings": [],
        "confidence": "high",
        "requires_user_review": True,
    }


def main() -> int:
    with tempfile.TemporaryDirectory() as tmp:
        vault = Path(tmp) / "Vault"
        vault.mkdir()
        (vault / "Knowledge" / "Terms").mkdir(parents=True)
        (vault / "Knowledge" / "Terms" / "Mihna.md").write_text("# Mihna\n\nA note about the Mihna.", encoding="utf-8")
        patches = [
            mock.patch("engine.knowledge_weaving.vault_index.get_settings", return_value=_settings(vault)),
            mock.patch("engine.knowledge_weaving.deepseek_client.is_configured", return_value=True),
            mock.patch("engine.knowledge_weaving.deepseek_client.generate_json", side_effect=_fake_deepseek),
        ]
        with patches[0], patches[1], patches[2]:
            response = client.post("/knowledge-weaving/preview", json={
                "document_id": None,
                "conversation_id": None,
                "message_id": None,
                "user_note": "Explain qaḍāʾ and Miḥna.",
                "note_type_hint": "auto",
                "destination_hint": "auto",
                "include_vault_candidates": True,
                "allow_new_link_suggestions": True,
            })
            assert response.status_code == 200, response.text
            preview = response.json()
            assert preview["note_type"] == "source_glossary"
            assert "Anything else" not in preview["markdown"]
            assert preview["validation"]["ok"] is True
            assert preview["new_link_suggestions"][0]["title"] == "Mihna as political theology"

            apply = client.post("/knowledge-weaving/apply", json={
                "plan_id": preview["plan_id"],
                "apply_mode": "create_note",
            })
            assert apply.status_code == 200, apply.text
            created = apply.json()["created_files"]
            assert created and Path(created[0]).exists()

            queued = client.post("/knowledge-weaving/apply", json={
                "plan_id": preview["plan_id"],
                "apply_mode": "queue_only",
            })
            assert queued.status_code == 200
            assert queued.json()["queued"] is True
    print("  PASS  Knowledge Weaving preview/apply API uses mocked DeepSeek safely.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
