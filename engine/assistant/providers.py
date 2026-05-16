"""LLM Provider abstraction for Zayn Assistant."""

from __future__ import annotations

import os
import httpx

class AssistantConfigurationError(Exception):
    pass

class AssistantGenerationError(Exception):
    pass

from engine.settings.local_settings import get_settings

def is_assistant_configured() -> bool:
    """Check if the necessary LLM env vars are set."""
    return bool(get_settings().get("llm", {}).get("api_key"))

def get_assistant_status() -> dict:
    """Get the current configuration status of the assistant."""
    settings = get_settings().get("llm", {})
    configured = is_assistant_configured()
    return {
        "configured": configured,
        "provider": settings.get("provider", "openai-compatible") if configured else None,
        "model": settings.get("model", "gpt-3.5-turbo") if configured else None,
        "reason": "" if configured else "Zayn assistant is not configured. Set ZAYN_LLM_API_KEY and provider settings."
    }

async def generate_chat_response(system_prompt: str, user_prompt: str) -> str:
    """Generate a response using the configured LLM provider (OpenAI-compatible)."""
    settings = get_settings().get("llm", {})
    api_key = settings.get("api_key")
    if not api_key:
        raise AssistantConfigurationError("Zayn assistant is not configured. Set ZAYN_LLM_API_KEY and provider settings.")
    
    base_url = settings.get("base_url", "https://api.openai.com/v1")
    model = settings.get("model", "gpt-3.5-turbo")
    
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }
    
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt}
        ],
        "temperature": 0.3
    }
    
    # Trim trailing slash from base url
    base_url = base_url.rstrip("/")
    endpoint = f"{base_url}/chat/completions"
    
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(endpoint, headers=headers, json=payload)
            response.raise_for_status()
            data = response.json()
            return data["choices"][0]["message"]["content"]
    except httpx.HTTPStatusError as exc:
        raise AssistantGenerationError(f"LLM API returned status {exc.response.status_code}") from exc
    except Exception as exc:
        raise AssistantGenerationError(f"Failed to generate response: {type(exc).__name__}") from exc
