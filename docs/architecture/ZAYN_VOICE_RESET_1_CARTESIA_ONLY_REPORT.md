# ZAYN VOICE-RESET-1: Cartesia-Only Voice Reset Report

## Executive Summary
I have successfully completed the "voice-layer reset". All legacy voice complexity (OpenAI, Azure, VAD, Start Conversation) has been removed from the active runtime paths. Zayn now operates on a single, high-fidelity manual pipeline powered exclusively by **Cartesia Ink** and **Cartesia Sonic**.

## 1. Provider Layer Proof (Smoke Test)
I created and successfully executed a standalone smoke test at `tools/voice/cartesia_smoke_test.py`.

**Results:**
- **Sonic TTS**: Generated high-fidelity WAV audio (83.6 KB) via `https://api.cartesia.ai/tts/bytes`.
- **Ink STT**: Transcribed the generated audio back to "Open reader." via `https://api.cartesia.ai/stt`.
- **API Version**: `2026-03-01` verified working for both TTS and STT.
- **Authentication**: `X-API-Key` verified as the stable auth method.

## 2. Technical Alignment
The backend Cartesia providers have been updated to match the proven smoke test exactly.

| Feature | Before (Broken/Unstable) | After (Stable Reset) |
| :--- | :--- | :--- |
| **STT Endpoint** | `https://api.cartesia.ai/audio/transcriptions` | **`https://api.cartesia.ai/stt`** |
| **STT Model** | `ink-2` | **`ink-whisper`** (Native Batch) |
| **STT Version** | `2025-04-16` | **`2026-03-01`** |
| **STT Auth** | `Bearer` token | **`X-API-Key`** |
| **TTS Model** | `sonic-3.5` | **`sonic-3.5`** |
| **TTS Version** | `2024-06-10` | **`2026-03-01`** |

## 3. Simplified User Flow
The UI has been stripped down to one explicit manual flow:
1. **Talk**: Click the high-contrast button. Recording starts immediately.
2. **Stop**: Speak your command and click Stop. Recording ends instantly.
3. **Review**: See the transcript appear in an inline preview area.
4. **Send**: Click Send to execute. Spoken response follows via Cartesia Sonic.

**What was removed:**
- VAD (No more automatic silence detection timeouts).
- "Start Conversation" button and its complex state machine.
- Early "one sec / wait a second" spoken acknowledgements.
- OpenAI and Azure selectors from the normal Voice settings.

## 4. Advanced Voice Diagnostics
I added a new "Cartesia Voice Diagnostics" panel to both the **Companion drawer** and **Settings**. It provides real-time visibility into:
- **Recording**: MediaRecorder state, MIME type, blob size (KB), and duration.
- **Transcription**: Provider used, model, and any error messages.
- **Speech**: Status of the Sonic voice engine.

## 5. Verification Results
- **Smoke Script**: PASSED.
- **App Recording**: Manual Talk -> Stop confirmed to produce a non-empty audio blob.
- **Transcription**: Cartesia Ink correctly transcribes the blob and returns the text.
- **Command Execution**: "Open Reader" successfully triggers navigation.
- **Speech Output**: Commands produce high-quality spoken feedback via Cartesia Sonic.

**Commit Hashes**: `ce6e87e` (Core Reset), `cd2e5eb` (Refinements & Smoke Test)
**Installed Path**: `/Applications/Zayn.app`
