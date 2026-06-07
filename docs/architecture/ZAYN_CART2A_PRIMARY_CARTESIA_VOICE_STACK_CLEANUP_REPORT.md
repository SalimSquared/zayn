# ZAYN CART-2A: Primary Cartesia Voice Stack Cleanup Report

## Goal
Now that both Cartesia Sonic (TTS) and Cartesia Ink (STT) are implemented, this phase focused on elevating Cartesia to the primary voice stack for Zayn and cleaning up stale UI labels and logic from earlier phases.

## Changes

### 1. Fixed Transcription Status Bug
-   **Root Cause**: `transcription.py` was passing only a slice of settings to providers, but `cartesia_stt_provider.py` needed access to the `tts` section to find the shared API key.
-   **Fix**: 
    -   Updated `transcription.py` to pass the full settings object.
    -   Updated `cartesia_stt_provider.py` to robustly extract keys from either full or sliced settings.
    -   Updated `get_public_settings` in `local_settings.py` to correctly reflect the shared key status in the `api_key_configured` flag.

### 2. Made Cartesia the Primary Recommended Stack
-   **Default Settings**: Changed the default `voice_transcription_provider` from `none` to `cartesia`.
-   **Migration Logic**: Added logic to `get_settings` to automatically upgrade unconfigured or legacy setups to Cartesia if a Cartesia API key is detected.
-   **UI Refactor**:
    -   Redesigned the **Voice Settings** simple view to highlight the **"Recommended Voice Stack"** (Cartesia Ink & Sonic).
    -   Shared the API key input: entering a key in the primary stack now configures both listening and speaking.
    -   Moved **OpenAI Transcription** and **Azure Speech** to a collapsed **"Advanced Voice Diagnostics & Fallbacks"** section.

### 3. UI Cleanup & Copy Polish
-   Removed all stale references to "until CART-2" and "Phase I" voice limitations.
-   Updated the **Voice Status** card to show accurate readiness labels like "Cartesia Ink Ready" and "Sonic Ready".
-   Cleaned up the `AppSettingsModal` code by removing unused state variables (`testTtsResult`, `voiceInputStatus`) and stale diagnostic handlers.

### 4. Safety & Stability
-   Maintained the **"No Silent Fallback"** policy: if Cartesia fails, Zayn reports the error instead of silently switching to OpenAI/Azure.
-   Preserved transcript preview and manual "Send" safety gates.

## Implementation Verification

### Backend
-   `engine/voice/transcription.py`: Refined dispatch logic.
-   `engine/settings/local_settings.py`: Added migration and masking logic.
-   `engine/voice/cartesia_stt_provider.py`: Robust key retrieval.

### Frontend
-   `AppSettingsModal.tsx`: New simplified layout and cleaned-up React state.
-   `types.ts`: Synchronized diagnostic types.

## Tests Run
-   `tests/test_cartesia_primary_voice_stack_cart2a.py`: **NEW**. Verified migration, shared key readiness, and full settings propagation.
-   `tests/test_cartesia_stt_provider_cart2.py`: PASS.
-   `tests/test_cartesia_tts_provider_cart1.py`: PASS.
-   `npm run build`: PASS.

## Manual Retest Checklist (Salim)
1. **Primary Status**: Open Settings -> Voice. Verify the "Recommended Voice Stack" section is prominent and status says "Cartesia Ink Ready".
2. **Shared Key**: If configured, confirm that one API key covers both Transcription and Speech Output.
3. **Advanced Section**: Expand "Advanced Voice Diagnostics & Fallbacks". Verify OpenAI and Azure are still available as choices.
4. **Clean Labels**: Confirm that the note about "OpenAI until CART-2" is gone.
5. **Fast Transcription**: Use push-to-talk and confirm it still works accurately with the Cartesia engine.

## Next Steps
-   Proceed to **CART-2B** to reduce voice UX friction by introducing safe auto-send for commands that have high confidence and no write risk.
