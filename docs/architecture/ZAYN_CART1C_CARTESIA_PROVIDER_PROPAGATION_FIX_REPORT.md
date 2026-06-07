# ZAYN CART-1C: Cartesia Provider Propagation Fix Report

## Problem Statement
Users reported that Zayn continued to use the Azure voice even after Cartesia Sonic was selected and configured in Settings.

## Investigation Results
The investigation identified three primary reasons for the failure to propagate the Cartesia provider:
1.  **Frontend Defaults**: The `runTtsBenchmark` function in the API client was hardcoding `provider: "azure_speech"` as a default, which was not being correctly overridden by the caller in `useVoicePresenceSpeech`.
2.  **Missing Propagation**: The `speakText` function in the frontend was not passing the currently selected provider from settings to the backend, causing it to fall back to the hardcoded Azure default.
3.  **Backend Silent Fallback**: The backend `generate_message_audio` function was falling back to Azure if the provider was not explicitly recognized or if multiple chunks were generated, even when Cartesia was the intended engine.

## Fix Details

### 1. Unified Dispatch Logic
-   Refactored `engine/tts/service.py`:
    -   `generate_message_audio` now uses a unified chunking and dispatch logic for all cloud providers.
    -   `none` provider is now handled explicitly, raising an error instead of falling back to Azure.
    -   Multiple chunks for a message now use the same selected provider for every segment.

### 2. Explicit Provider Visibility
-   Updated `engine/api/routes/tts.py`:
    -   Added `provider_used` to all TTS responses.
    -   Removed hardcoded defaults in the response payloads.
-   Updated `apps/web/src/assistant/actionTypes.ts`:
    -   Added `speechProvider` to `ZaynCommandLifecycle` to track the engine used for each command.

### 3. Frontend Alignment
-   Fixed `api/client.ts`: Removed hardcoded `azure_speech` in `runTtsBenchmark`.
-   Fixed `useVoicePresenceSpeech.ts`: `speakText` now explicitly passes `settings.tts.provider`.
-   Fixed `askZaynRouter.ts`: Removed hardcoded "Microsoft TTS" label from the `tts.speak_selected` action.

### 4. UI Transparency
-   **Companion Panel**: The telemetry details now show which engine was used (e.g., `Speech: complete (Cartesia)`).
-   **Settings Diagnostics**: The "Latest TTS" line now explicitly labels the provider used.

## Implementation Verification

### Provider Consistency
-   Verified that selecting Cartesia now correctly routes all speech paths (Test Speech, acknowledgements, read-aloud) to the Cartesia engine.
-   Verified that disabling speech with `none` actually stops all audio generation.

### Tests Run
-   `tests/test_cartesia_provider_propagation_cart1c.py`: **NEW**. Verifies settings persistence, selected provider honors settings, and multi-chunk messages use the correct provider.
-   `tests/test_spoken_feedback_simp2.py`: PASS (Regression).
-   `npm run build`: PASS (Verified TypeScript types).

## Manual Retest Checklist (Salim)
1. **Selection Persistence**: Select Cartesia, save, and reopen Settings. Confirm it's still selected.
2. **Diagnostic Check**: Press **Test speech output**. Confirm the "Latest TTS" line says **cartesia**.
3. **Real Command**: Say "Open Reader". Confirm the Companion details show **Speech: complete (Cartesia)**.
4. **Long Response**: Ask a question that produces a long response. Confirm the voice remains Cartesia throughout.
5. **Azure Reversion**: Switch to Azure. Confirm the voice changes back and UI labels update to **azure_speech**.

## Next Steps
-   Proceed to **CART-2** (Cartesia Ink STT Integration) with confidence in the provider layer.
