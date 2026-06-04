"""Tests for Zayn model role status."""

import copy
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))

from engine.assistant.model_roles import model_roles_status
from engine.settings.local_settings import DEFAULT_SETTINGS


def _settings_with_deepseek_key() -> dict:
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    settings["llm"]["provider"] = "deepseek"
    settings["llm"]["api_key"] = "secret-deepseek-key"
    settings["llm"]["model"] = "deepseek-chat"
    return settings


def test_model_roles_missing_key(monkeypatch):
    settings = copy.deepcopy(DEFAULT_SETTINGS)
    monkeypatch.setattr("engine.assistant.model_roles.get_settings", lambda: settings)

    result = model_roles_status()
    serious = next(role for role in result["roles"] if role["role"] == "serious_reasoning")

    assert result["summary"]["deterministic_fallback"] is True
    assert serious["status"] == "missing_key"
    assert serious["configured"] is False
    assert "api_key" not in str(result)


def test_model_roles_deepseek_mapping(monkeypatch):
    settings = _settings_with_deepseek_key()
    monkeypatch.setattr("engine.assistant.model_roles.get_settings", lambda: settings)

    result = model_roles_status()
    serious = next(role for role in result["roles"] if role["role"] == "serious_reasoning")
    fast = next(role for role in result["roles"] if role["role"] == "fast_routing")
    fallback = next(role for role in result["roles"] if role["role"] == "fallback_deterministic")

    assert serious["status"] == "configured"
    assert serious["provider"] == "deepseek"
    assert serious["model"] == "deepseek-reasoner"
    assert fast["status"] == "configured"
    assert fast["model"] == "deepseek-chat"
    assert fallback["status"] == "fallback"
    assert "secret-deepseek-key" not in str(result)
