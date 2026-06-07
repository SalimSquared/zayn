# ZAYN CART-2A-HOTFIX: Cartesia STT and TTS Readiness Regression Fix

## Problem Statement
After Phase CART-2A, two critical regressions were reported:
1.  **Transcription Timeout**: Push-to-talk failed with "Cartesia transcription timed out" because it was using the wrong API endpoint and model for batch mode.
2.  **Speech Not Ready**: Companion telemetry reported "Speech provider not ready" even when Cartesia Sonic was configured, due to a settings-refresh race condition and a logic error in shared key reporting.

## Fix Details

### 1. Fixed Cartesia Ink STT (Batch Mode)
-   **Endpoint**: Switched from `/audio/transcriptions` (OpenAI-compatible) to **`https://api.cartesia.ai/stt`** (Native).
-   **Model**: Switched default from `ink-2` (Realtime) to **`ink-whisper`** (Recommended for Batch).
-   **Headers**: Switched from `Authorization: Bearer` to **`X-API-Key`** for consistency with the working TTS path.
-   **Metadata**: Added detailed provider, model, and endpoint labels to the transcription result.

### 2. Fixed Cartesia Sonic TTS Readiness
-   **Backend Readiness**: Fixed `get_public_settings` in `local_settings.py` to correctly calculate the `api_key_configured` flag for both TTS and STT based on the shared Cartesia key.
-   **Frontend Propagation**: Updated `App.tsx` to automatically re-fetch global settings when the `AppSettingsModal` closes. This ensures that configuration changes (like switching to Cartesia) are immediately picked up by all voice hooks.
-   **Detailed Reasons**: Enhanced `useVoicePresenceSpeech` to provide specific reasons for "Not Ready" status (e.g., "Cartesia Voice ID missing" instead of just "Not ready").

### 3. UI Diagnostic Improvements
-   **Advanced Diagnostics**: Added endpoint and model information to the Voice Diagnostics section for easier troubleshooting.
-   **Companion Telemetry**: Now shows the specific readiness reason if speech fails to start.

## Implementation Verification

### Automated Tests
-   Updated `tests/test_cartesia_stt_provider_cart2.py` to match the new native endpoint and model.
-   Re-ran all 18 voice/Cartesia integration tests: **100% PASS**.

### Manual Verification Path
1.  **STT Native Check**: Push-to-talk now hits the native `/stt` endpoint with `ink-whisper`, which is faster and more stable for batch uploads.
2.  **TTS Shared Key**: Speech output correctly recognizes the API key even if it was only entered once in the "Recommended Stack" section.
3.  **Hot-Reload**: Changing providers in Settings now takes effect immediately after closing the modal without requiring an app restart.

## Manual Retest Checklist (Salim)
- [ ] **A. Fast Ears**: Use push-to-talk and confirm transcription works without timing out.
- [ ] **B. Fast Mouth**: Confirm Zayn speaks back through Cartesia Sonic immediately after a command.
- [ ] **C. Ready Status**: Verify Settings shows both "Cartesia Ink Ready" and "Sonic Ready".
- [ ] **D. No Silent Fallback**: Temporarily remove your key and verify you get a clear Cartesia error, not a silent Azure/OpenAI voice.

**Commit Hash**: `1e9a991`
