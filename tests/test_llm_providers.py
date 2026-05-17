"""Validation for LLM provider request shapes and structured errors.

No real provider calls are made. Run from the repo root:

    python3.11 tests/test_llm_providers.py
"""

from __future__ import annotations

import asyncio
import os
import sys
import tempfile
from pathlib import Path
from unittest import mock

import httpx

REPO_ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(REPO_ROOT))
_TEST_DATA_DIR = tempfile.TemporaryDirectory()
os.environ["ZAYN_DATA_DIR"] = _TEST_DATA_DIR.name

from engine.assistant.providers import (  # noqa: E402
    PROVIDERS,
    AssistantConfigurationError,
    _extract_provider_error,
    build_request,
    generate_chat_response,
    test_connection,
)


def _settings(provider: str, *, api_key: str = "secret-key") -> dict:
    spec = PROVIDERS.get(provider)
    return {
        "provider": provider,
        "spec": spec,
        "base_url": spec.base_url if spec else "",
        "model": "model-under-test",
        "api_key": api_key,
    }


def main() -> int:
    results: list[tuple[str, bool]] = []

    def check(name: str, ok: bool) -> None:
        results.append((name, ok))
        print(f"  {'PASS' if ok else 'FAIL'}  {name}")

    # --- provider-specific payloads ---
    spec, endpoint, headers, payload = build_request(
        "system prompt",
        "user prompt",
        _settings("anthropic"),
    )
    check("Anthropic uses /messages", endpoint.endswith("/messages"))
    check("Anthropic uses x-api-key header", headers.get("x-api-key") == "secret-key")
    check("Anthropic keeps system prompt top-level", payload.get("system") == "system prompt")
    check(
        "Anthropic messages do not include a system role",
        all(message.get("role") != "system" for message in payload["messages"]),
    )

    spec, endpoint, headers, payload = build_request(
        "system prompt",
        "user prompt",
        _settings("openai"),
    )
    check("OpenAI-compatible uses chat completions", endpoint.endswith("/chat/completions"))
    check("OpenAI-compatible uses bearer auth", headers.get("Authorization") == "Bearer secret-key")
    check(
        "OpenAI-compatible includes system and user messages",
        [message["role"] for message in payload["messages"]] == ["system", "user"],
    )

    spec, endpoint, headers, payload = build_request(
        "system prompt",
        "user prompt",
        _settings("gemini"),
    )
    check("Gemini uses native generateContent endpoint", endpoint.endswith(":generateContent"))
    check("Gemini uses x-goog-api-key header", headers.get("x-goog-api-key") == "secret-key")
    check("Gemini uses systemInstruction", "systemInstruction" in payload)
    check("Gemini uses contents rather than OpenAI messages", "messages" not in payload)

    # --- configuration and provider error details ---
    missing_key_ok = False
    try:
        build_request("system", "user", _settings("anthropic", api_key=""))
    except AssistantConfigurationError as exc:
        missing_key_ok = (
            exc.detail["message"] == "LLM API key is not configured."
            and "secret-key" not in str(exc.detail)
        )
    check("missing API key returns a structured safe error", missing_key_ok)

    response = httpx.Response(
        400,
        json={"error": {"message": "invalid model name"}},
        request=httpx.Request("POST", "https://example.test"),
    )
    check(
        "provider error body is parsed",
        _extract_provider_error(response) == "invalid model name",
    )

    async def rejected_request() -> bool:
        class FakeClient:
            def __init__(self, *args, **kwargs):
                pass

            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return None

            async def post(self, *args, **kwargs):
                return httpx.Response(
                    400,
                    json={"error": {"message": "bad request without secrets"}},
                    request=httpx.Request("POST", "https://example.test"),
                )

        with mock.patch(
            "engine.assistant.providers._safe_settings",
            return_value=_settings("openai"),
        ):
            with mock.patch("engine.assistant.providers.httpx.AsyncClient", FakeClient):
                try:
                    await generate_chat_response("system", "user")
                except Exception as exc:  # noqa: BLE001
                    detail = getattr(exc, "detail", {})
                    return (
                        detail.get("http_status") == 400
                        and detail.get("provider_error") == "bad request without secrets"
                        and "secret-key" not in str(detail)
                    )
        return False

    check("provider rejection becomes structured and scrubbed", asyncio.run(rejected_request()))

    async def test_connection_missing_key() -> bool:
        with mock.patch(
            "engine.assistant.providers._safe_settings",
            return_value=_settings("anthropic", api_key=""),
        ):
            result = await test_connection()
            return (
                result.get("status") == "error"
                and result.get("configured") is False
                and "API key" in result.get("message", "")
            )

    check("test connection returns useful missing-key error",
          asyncio.run(test_connection_missing_key()))

    print()
    failed = [name for name, ok in results if not ok]
    if failed:
        print(f"VALIDATION FAILED — {len(failed)} of {len(results)} failed.")
        return 1
    print(f"VALIDATION PASSED — all {len(results)} checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
