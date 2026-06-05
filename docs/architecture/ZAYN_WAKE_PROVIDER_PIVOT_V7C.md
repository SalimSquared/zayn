# Zayn Wake Provider Pivot V7C

## Executive Summary

Picovoice/Porcupine remains a useful local wake engine, but it is no longer the
default recommendation for Zayn because it can introduce Picovoice Console,
AccessKey, custom Web `.ppn` model, and possible organization/business-account
friction. Zayn should keep Porcupine as an optional provider for users who
already have that setup, while making the provider architecture friendly to
open/local paths.

The V7C implementation path is:

1. Keep Manual Test Provider as the always-available fallback.
2. Keep Porcupine Web optional.
3. Add an `openwakeword_local` provider shell with backend status/start/stop
   endpoints and exact dependency/model diagnostics.
4. Keep `sherpa_onnx_future` as a future heavier local candidate.

V7C does not fake wake detection. If openWakeWord dependencies or model files
are missing, Zayn reports that clearly and does not listen.

## Why Porcupine Is Optional

Porcupine Web has good accuracy and runs locally in the Tauri WebView, but the
setup story depends on Picovoice credentials and a Web keyword model. That is
not ideal for a personal-local assistant OS where the default path should avoid
business-gated signup workflows. The existing Porcupine code should stay
because it is already provider-isolated and useful for users who can configure
it.

## openWakeWord Feasibility

openWakeWord can theoretically run inside Zayn's Python/FastAPI sidecar because
the desktop app already launches a local Python backend and the install script
updates bundled Python dependencies from `requirements.txt`.

Current bundled dependency check:

- `numpy`: present
- `onnxruntime`: missing
- `openwakeword`: missing
- `sounddevice`: missing
- `pyaudio`: missing

Because wake detection needs both an inference runtime and local audio capture,
V7C should not add these dependencies blindly. `onnxruntime` and audio packages
can significantly affect app size, macOS permissions, packaging, and install
reliability.

## Model Files

openWakeWord requires local model files, typically ONNX. Model files should live
under Zayn App Support, using the existing wake model store:

`~/Library/Application Support/com.zayn/data/voice/wake/`

Model files should not be committed unless they are intentionally reviewed,
tiny, licensed, and explicitly approved. V7C treats models as user-provided
runtime artifacts.

## Packaging Notes

The current install flow is:

`bash scripts/build_and_install_zayn.sh`

It runs frontend build, installs Python dependencies into:

`apps/web/src-tauri/resources/python/bin/python3`

then builds and installs the Tauri app. This can support optional dependencies,
but adding wake inference/audio packages should be a separate packaging decision
because they may require native wheels or PortAudio-style runtime support.

## Worker Shape

A Python wake worker can be safe if it obeys these constraints:

- only starts while Zayn app is open and in-app wake is enabled
- uses the selected/default mic locally
- never sends ambient audio to cloud transcription
- releases the mic on stop, pause, or TTS playback
- reports status through local endpoints
- emits only wake events, not raw audio

V7C uses HTTP status/start/stop endpoints as the lowest-risk bridge:

- `GET /voice/wake/status`
- `POST /voice/wake/openwakeword/start`
- `POST /voice/wake/openwakeword/stop`

A later phase can replace polling with WebSocket events once the real worker is
approved.

## sherpa-onnx

sherpa-onnx is powerful and can cover wake/STT/TTS-style local speech features,
but it is heavier than V7C needs. It should remain a future provider candidate
until the basic openWakeWord packaging/audio loop is proven.

## Recommended Immediate Path

Use the provider matrix:

- Manual Test Provider: default and always available.
- openWakeWord Local: preferred open/local prototype, setup-ready until
  dependencies and a model are installed.
- Porcupine Web: optional Picovoice path.
- sherpa-onnx: future/heavier local candidate.

Next implementation phase should decide whether to add `onnxruntime`,
`openwakeword`, and `sounddevice` to the bundled Python environment, then
implement the real mic loop with TTS pause/resume protection.
