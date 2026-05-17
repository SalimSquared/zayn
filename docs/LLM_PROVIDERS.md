# Zayn LLM Providers

Zayn stores assistant settings locally in:

```text
~/Library/Application Support/com.zayn/data/settings/zayn_settings.json
```

API keys are local-only. The backend masks them before returning settings to
the frontend and structured error responses must never include the key.

## Supported Providers

Zayn does not treat every provider as OpenAI-compatible.

| Provider | Request format |
| --- | --- |
| Claude / Anthropic | Native Anthropic Messages API. Uses `x-api-key`, `anthropic-version`, top-level `system`, and user messages. |
| OpenAI | OpenAI chat completions API. Uses `Authorization: Bearer`. |
| DeepSeek | OpenAI-compatible chat completions API at the DeepSeek base URL. |
| Gemini | Native Gemini `generateContent` API with `systemInstruction` and `contents`. |
| Custom / OpenAI-compatible | User-provided base URL with OpenAI chat completions shape. |

The model field is intentionally free text. Paste the exact model name from
the provider dashboard instead of relying on stale hardcoded model lists.

## Test Connection

Use **Settings -> Assistant / LLM Provider -> Test assistant** before using Ask
Zayn or Study generation. Zayn sends a tiny request:

```text
Reply with exactly: ok
```

The response reports provider, model, success/failure, response time, and a
sanitized provider error if the provider rejects the request.

## Error Shape

Provider failures are normalized before reaching the UI:

```json
{
  "status": "error",
  "provider": "anthropic",
  "model": "your-model",
  "http_status": 400,
  "message": "Provider rejected the request.",
  "provider_error": "The sanitized provider message.",
  "hint": "Check that the selected provider, base URL, model name, and API key belong together."
}
```

Ask Zayn and Study panels display the message and hint, and expose **Copy error
details** so failures can be pasted into a debugging chat without exposing
secrets.
