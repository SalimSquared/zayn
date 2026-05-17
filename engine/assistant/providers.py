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
    
    base_url = settings.get("base_url", "https://api.openai.com/v1").rstrip("/")
    model = settings.get("model", "gpt-3.5-turbo")
    provider = settings.get("provider", "openai-compatible").lower()

    # Google Gemini API support
    if "google" in provider or "gemini" in provider:
        headers = {
            "x-goog-api-key": api_key,
            "Content-Type": "application/json",
        }
        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {"temperature": 0.3, "maxOutputTokens": 4096},
        }
        endpoint = f"{base_url}/models/{model}:generateContent"
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(endpoint, headers=headers, json=payload)
                response.raise_for_status()
                data = response.json()
                return data["candidates"][0]["content"]["parts"][0]["text"]
        except httpx.HTTPStatusError as exc:
            raise AssistantGenerationError(
                f"LLM API returned status {exc.response.status_code}: {exc.response.text}"
            ) from exc
        except Exception as exc:
            raise AssistantGenerationError(f"Failed to generate response: {type(exc).__name__}") from exc

    # Anthropic API support
    if "claude" in provider or "anthropic" in provider:
        headers = {
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json"
        }
        
        # Anthropic doesn't use the standard system prompt format in messages array, it uses a top-level system parameter
        payload = {
            "model": model,
            "system": system_prompt,
            "messages": [
                {"role": "user", "content": user_prompt}
            ],
            "max_tokens": 4096,
            "temperature": 0.3
        }
        
        endpoint = f"{base_url}/messages"
        
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(endpoint, headers=headers, json=payload)
                response.raise_for_status()
                data = response.json()
                return data["content"][0]["text"]
        except httpx.HTTPStatusError as exc:
            raise AssistantGenerationError(f"LLM API returned status {exc.response.status_code}: {exc.response.text}") from exc
        except Exception as exc:
            raise AssistantGenerationError(f"Failed to generate response: {type(exc).__name__}") from exc

    # OpenAI-compatible API support (OpenAI, DeepSeek, Local models)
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
