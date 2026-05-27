"""DeepSeek client for structured Knowledge Weaving synthesis."""

from __future__ import annotations

import json
from typing import Any

import httpx

from engine.settings.local_settings import get_settings


class DeepSeekConfigurationError(Exception):
    pass


class DeepSeekGenerationError(Exception):
    pass


def deepseek_settings() -> dict[str, Any]:
    all_settings = get_settings()
    settings = all_settings.get("knowledge_weaving", {})
    llm = all_settings.get("llm", {})
    # If no dedicated key is set, reuse the main LLM key when DeepSeek is the
    # selected assistant provider — the user shouldn't have to enter it twice.
    dedicated_key = settings.get("deepseek_api_key", "")
    llm_fallback_key = llm.get("api_key", "") if llm.get("provider", "") == "deepseek" else ""
    api_key = dedicated_key or llm_fallback_key
    return {
        "enabled": bool(settings.get("enabled", False)),
        "api_key": api_key,
        "base_url": (settings.get("deepseek_base_url") or "https://api.deepseek.com/v1").rstrip("/"),
        "model": settings.get("deepseek_model") or "deepseek-chat",
        "temperature": float(settings.get("temperature", 0.2)),
    }


def is_configured() -> bool:
    settings = deepseek_settings()
    return bool(settings["enabled"] and settings["api_key"] and settings["model"])


async def generate_json(system_prompt: str, user_prompt: str) -> dict[str, Any]:
    settings = deepseek_settings()
    if not settings["enabled"]:
        raise DeepSeekConfigurationError("Knowledge Weaving is disabled in Settings.")
    if not settings["api_key"]:
        raise DeepSeekConfigurationError("DeepSeek API key is not configured for Knowledge Weaving.")
    payload = {
        "model": settings["model"],
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": settings["temperature"],
        "response_format": {"type": "json_object"},
    }
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(connect=15.0, read=240.0, write=30.0, pool=5.0)) as client:
            response = await client.post(
                f"{settings['base_url']}/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings['api_key']}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
    except Exception as exc:  # noqa: BLE001
        raise DeepSeekGenerationError(f"Failed to reach DeepSeek: {exc}") from exc
    if response.status_code >= 400:
        raise DeepSeekGenerationError(f"DeepSeek rejected the request: {response.text[:1000]}")
    try:
        content = response.json()["choices"][0]["message"]["content"]
        return json.loads(content)
    except Exception as exc:  # noqa: BLE001
        raise DeepSeekGenerationError("DeepSeek returned invalid JSON.") from exc


async def test_connection() -> dict[str, Any]:
    try:
        data = await generate_json(
            "Return JSON only.",
            '{"task":"reply with {\"ok\":true}"}',
        )
        return {"status": "ok", "configured": True, "sample": data}
    except (DeepSeekConfigurationError, DeepSeekGenerationError) as exc:
        return {"status": "error", "configured": False, "message": str(exc)}

