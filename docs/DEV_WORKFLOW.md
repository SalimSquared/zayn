# Zayn Development Workflow

## Fast Iteration

Run the desktop app in dev mode:

```bash
cd apps/web
npm run tauri:dev
```

This uses Vite for the frontend and launches the local FastAPI backend.

## Install Updated App

To build and replace `/Applications/Zayn.app`:

```bash
bash scripts/build_and_install_zayn.sh
```

`npm run build` only builds the web frontend. It does not install or update the
macOS app.

## Optional Docling Parser

PyMuPDF is the fast built-in parser. Docling is optional because it needs a
separate Python environment from Chatterbox TTS.

Zayn now auto-detects the standard worker path:

```text
~/.venvs/zayn-docling/bin/python
```

In the app, open **Clean -> Advanced Parser** and click **Set up Advanced
Parser**. Zayn runs:

```bash
bash scripts/setup_docling_worker_env.sh
```

then verifies that the worker can import `docling` and saves the path locally.
Run the script manually only if automatic setup fails.

## TTS Diagnostics

Check the current TTS provider/device/model/profile status:

```bash
curl http://127.0.0.1:8765/tts/status
```

Azure Speech Ollie is the default live-reading provider. Configure the key and
region in **Settings -> Zayn Voice / Text-to-Speech**, or set local environment
variables before starting the backend:

```bash
ZAYN_AZURE_SPEECH_KEY=...
ZAYN_AZURE_SPEECH_REGION=eastus
ZAYN_AZURE_SPEECH_VOICE=en-GB-OllieMultilingualNeural
```

Chatterbox remains available as an experimental local provider:

```bash
ZAYN_TTS_PROVIDER=chatterbox
```

Select a Chatterbox device before starting Zayn:

```bash
ZAYN_TTS_DEVICE=auto  # auto | cpu | mps | cuda
```

See `docs/TTS_PERFORMANCE.md` for timing fields and prepared-audio planning.
