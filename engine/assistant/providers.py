"""Explicit LLM provider integrations for Zayn Assistant."""

from __future__ import annotations

import json
import time
from dataclasses import dataclass
from typing import Any

import httpx

from engine.settings.local_settings import get_settings


class AssistantConfigurationError(Exception):
    """Raised when local LLM settings are incomplete."""

    def __init__(self, detail: dict[str, Any]):
        self.detail = detail
        super().__init__(detail.get("message", "Assistant is not configured."))


class AssistantGenerationError(Exception):
    """Raised when the provider rejects or fails a request."""

    def __init__(self, detail: dict[str, Any]):
        self.detail = detail
        super().__init__(detail.get("message", "Assistant request failed."))


@dataclass
class ProviderSpec:
    id: str
    display_name: str
    base_url: str
    protocol: str
    default_model: str = ""


PROVIDERS: dict[str, ProviderSpec] = {
    "anthropic": ProviderSpec(
        id="anthropic",
        display_name="Claude (Anthropic)",
        base_url="https://api.anthropic.com/v1",
        protocol="anthropic_messages",
    ),
    "openai": ProviderSpec(
        id="openai",
        display_name="OpenAI",
        base_url="https://api.openai.com/v1",
        protocol="openai_chat_completions",
    ),
    "deepseek": ProviderSpec(
        id="deepseek",
        display_name="DeepSeek",
        base_url="https://api.deepseek.com/v1",
        protocol="openai_chat_completions",
    ),
    "gemini": ProviderSpec(
        id="gemini",
        display_name="Google Gemini",
        base_url="https://generativelanguage.googleapis.com/v1beta",
        protocol="gemini_generate_content",
    ),
    "custom": ProviderSpec(
        id="custom",
        display_name="Custom / OpenAI-compatible",
        base_url="",
        protocol="openai_chat_completions",
    ),
}


def _safe_settings() -> dict[str, Any]:
    settings = get_settings().get("llm", {})
    provider_id = (settings.get("provider") or "anthropic").lower()
    spec = PROVIDERS.get(provider_id)
    if spec is None:
        return {
            **settings,
            "provider": provider_id,
            "spec": None,
        }
    base_url = (settings.get("base_url") or spec.base_url).rstrip("/")
    model = (settings.get("model") or spec.default_model or "").strip()
    return {
        **settings,
        "provider": provider_id,
        "base_url": base_url,
        "model": model,
        "spec": spec,
    }


def _detail(
    *,
    provider: str,
    model: str,
    message: str,
    http_status: int | None = None,
    provider_error: str | None = None,
    hint: str | None = None,
) -> dict[str, Any]:
    return {
        "status": "error",
        "provider": provider,
        "model": model,
        "http_status": http_status,
        "message": message,
        "provider_error": provider_error,
        "hint": hint or (
            "Use Settings -> Assistant to test the provider connection, then "
            "check that the model name and API key match the selected provider."
        ),
    }


def _extract_provider_error(response: httpx.Response) -> str:
    text = response.text
    try:
        body = response.json()
    except Exception:
        return text[:2000]
    if isinstance(body, dict):
        err = body.get("error")
        if isinstance(err, dict):
            msg = err.get("message") or err.get("detail") or json.dumps(err)
            return str(msg)[:2000]
        if isinstance(err, str):
            return err[:2000]
        for key in ("message", "detail", "error_description"):
            if isinstance(body.get(key), str):
                return body[key][:2000]
    return json.dumps(body)[:2000]


def _validate(settings: dict[str, Any]) -> tuple[ProviderSpec, str, str, str]:
    provider = settings["provider"]
    spec = settings.get("spec")
    model = settings.get("model", "")
    base_url = settings.get("base_url", "")
    api_key = settings.get("api_key", "")

    if spec is None:
        raise AssistantConfigurationError(_detail(
            provider=provider,
            model=model,
            message=f"Unsupported LLM provider: {provider}",
            hint="Choose Anthropic, OpenAI, DeepSeek, Gemini, or Custom.",
        ))
    if not api_key:
        raise AssistantConfigurationError(_detail(
            provider=provider,
            model=model,
            message="LLM API key is not configured.",
            hint="Open Settings -> Assistant and add the API key for this provider.",
        ))
    if not model:
        raise AssistantConfigurationError(_detail(
            provider=provider,
            model=model,
            message="No LLM model is configured.",
            hint="Open Settings -> Assistant and enter the exact model name from your provider.",
        ))
    if not base_url:
        raise AssistantConfigurationError(_detail(
            provider=provider,
            model=model,
            message="No base URL is configured for this provider.",
            hint="Custom providers must provide an OpenAI-compatible base URL.",
        ))
    return spec, api_key, base_url, model


def is_assistant_configured() -> bool:
    settings = _safe_settings()
    return bool(settings.get("api_key") and settings.get("model"))


def get_assistant_status() -> dict:
    settings = _safe_settings()
    spec = settings.get("spec")
    configured = bool(settings.get("api_key") and settings.get("model") and spec)
    return {
        "configured": configured,
        "provider": settings["provider"] if configured else settings.get("provider"),
        "provider_label": spec.display_name if spec else settings.get("provider"),
        "model": settings.get("model") if configured else settings.get("model"),
        "reason": "" if configured else (
            "Zayn assistant is not configured. Add an API key and exact model "
            "name in Settings -> Assistant."
        ),
    }


def _openai_request(spec: ProviderSpec, base_url: str, model: str,
                    api_key: str, system_prompt: str, user_prompt: str
                    ) -> tuple[str, dict[str, str], dict[str, Any]]:
    return (
        f"{base_url}/chat/completions",
        {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.3,
        },
    )


def _anthropic_request(spec: ProviderSpec, base_url: str, model: str,
                       api_key: str, system_prompt: str, user_prompt: str
                       ) -> tuple[str, dict[str, str], dict[str, Any]]:
    return (
        f"{base_url}/messages",
        {
            "x-api-key": api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        },
        {
            "model": model,
            "system": system_prompt,
            "messages": [{"role": "user", "content": user_prompt}],
            "max_tokens": 2048,
            "temperature": 0.3,
        },
    )


def _gemini_request(spec: ProviderSpec, base_url: str, model: str,
                    api_key: str, system_prompt: str, user_prompt: str
                    ) -> tuple[str, dict[str, str], dict[str, Any]]:
    return (
        f"{base_url}/models/{model}:generateContent",
        {
            "x-goog-api-key": api_key,
            "Content-Type": "application/json",
        },
        {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [
                {"role": "user", "parts": [{"text": user_prompt}]},
            ],
            "generationConfig": {
                "temperature": 0.3,
                "maxOutputTokens": 2048,
            },
        },
    )


def build_request(system_prompt: str, user_prompt: str,
                  settings: dict[str, Any] | None = None
                  ) -> tuple[ProviderSpec, str, dict[str, str], dict[str, Any]]:
    active = _safe_settings() if settings is None else settings
    spec, api_key, base_url, model = _validate(active)
    if spec.protocol == "anthropic_messages":
        endpoint, headers, payload = _anthropic_request(
            spec, base_url, model, api_key, system_prompt, user_prompt)
    elif spec.protocol == "gemini_generate_content":
        endpoint, headers, payload = _gemini_request(
            spec, base_url, model, api_key, system_prompt, user_prompt)
    else:
        endpoint, headers, payload = _openai_request(
            spec, base_url, model, api_key, system_prompt, user_prompt)
    return spec, endpoint, headers, payload


def parse_response(spec: ProviderSpec, body: dict[str, Any]) -> str:
    try:
        if spec.protocol == "anthropic_messages":
            content = body["content"]
            parts = [
                part.get("text", "")
                for part in content
                if isinstance(part, dict) and part.get("type") == "text"
            ]
            return "\n".join(parts).strip()
        if spec.protocol == "gemini_generate_content":
            parts = body["candidates"][0]["content"]["parts"]
            return "\n".join(
                part.get("text", "") for part in parts if isinstance(part, dict)
            ).strip()
        return body["choices"][0]["message"]["content"].strip()
    except Exception as exc:  # noqa: BLE001
        raise AssistantGenerationError(_detail(
            provider=spec.id,
            model="",
            message="Provider response did not match the expected format.",
            provider_error=json.dumps(body)[:2000],
            hint=f"Zayn received a response, but could not parse it as {spec.display_name}.",
        )) from exc


async def generate_chat_response(system_prompt: str, user_prompt: str) -> str:
    settings = _safe_settings()
    spec, endpoint, headers, payload = build_request(system_prompt, user_prompt, settings)
    model = settings.get("model", "")
    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(connect=15.0, read=360.0, write=30.0, pool=5.0)
        ) as client:
            response = await client.post(endpoint, headers=headers, json=payload)
        if response.status_code >= 400:
            raise AssistantGenerationError(_detail(
                provider=spec.id,
                model=model,
                http_status=response.status_code,
                message="Provider rejected the request.",
                provider_error=_extract_provider_error(response),
                hint=(
                    "Check that the selected provider, base URL, model name, "
                    "and API key belong together."
                ),
            ))
        return parse_response(spec, response.json())
    except (AssistantConfigurationError, AssistantGenerationError):
        raise
    except Exception as exc:  # noqa: BLE001
        raise AssistantGenerationError(_detail(
            provider=spec.id,
            model=model,
            message=f"Failed to reach provider ({type(exc).__name__}).",
            provider_error=str(exc),
            hint="Check your network connection and provider base URL.",
        )) from exc


async def test_connection() -> dict[str, Any]:
    settings = _safe_settings()
    started = time.perf_counter()
    try:
        text = await generate_chat_response(
            "You are testing a connection. Reply with exactly: ok",
            "Reply with exactly: ok",
        )
        elapsed_ms = round((time.perf_counter() - started) * 1000)
        return {
            "status": "ok",
            "configured": True,
            "provider": settings["provider"],
            "model": settings.get("model", ""),
            "response_time_ms": elapsed_ms,
            "sample": text[:80],
        }
    except AssistantConfigurationError as exc:
        return asdict_error(exc.detail)
    except AssistantGenerationError as exc:
        return asdict_error(exc.detail)


def asdict_error(detail: dict[str, Any]) -> dict[str, Any]:
    return {
        "status": "error",
        "configured": False,
        **detail,
    }
