# engine/settings/

Local personal configuration manager for Zayn.

Zayn is designed as a local desktop app. You configure your LLM provider, Docling worker path, and Markdown export settings within the app itself.

## How it works

1. **Environment Variables**: `ZAYN_LLM_API_KEY`, `ZAYN_LLM_PROVIDER`, `ZAYN_DOCLING_PYTHON` have highest priority. This ensures developer shell scripts always work.
2. **`.env.local`**: If placed in the repo root, these variables are loaded automatically (requires `python-dotenv`).
3. **Local JSON file**: Saved from the app UI to `data/settings/zayn_settings.json`. Used if environment variables aren't set.

## Security

`zayn_settings.json` is `gitignored`. Your API key remains entirely local to your machine. The frontend UI will only receive a masked version (`api_key_configured: true`).

Future enhancement: macOS Keychain integration for the API key.