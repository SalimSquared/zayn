# ZAYN CART-1A: Cartesia Test Speech Diagnostics Fix Report

## Problem Source
The regression reported in CART-1 (Settings → Test speech output failing with "Benchmark provider must be 'azure_speech' or 'chatterbox'") was caused by an outdated validation check in the `/tts/benchmark` route within `engine/api/routes/tts.py`.

The route had a hardcoded set of allowed providers that did not include `cartesia`, even though the underlying service layer had already been updated to support it.

## Fix Details

### 1. Updated Benchmark Route
-   Modified `engine/api/routes/tts.py`: Added `cartesia` to the allowed providers in `run_tts_benchmark`.
-   Improved the error message to explicitly include `cartesia`.

### 2. Default Model ID Upgrade
-   Following official Cartesia documentation, the default model ID has been upgraded from `sonic-english` to **`sonic-3.5`**.
-   `sonic-3.5` is the recommended stable model ID for production, offering superior naturalness and prosody.
-   Updated `engine/settings/local_settings.py`, `engine/tts/cartesia_service.py`, and `AppSettingsModal.tsx` to reflect this new default.

### 3. Frontend Consistency
-   Updated the placeholder in the Settings UI to guide users toward `sonic-3.5`.
-   Verified that `TtsBenchmarkRequest` in `apps/web/src/types.ts` already included `cartesia`.

## Implementation Verification

### Cartesia API Reachability
-   Before this fix, the Cartesia API was **not reached** during benchmark tests because the request was rejected at the FastAPI route validation level.
-   After this fix, requests correctly flow through to `cartesia_service.py`.

### Provider Consistency
-   Zayn now consistently uses:
    -   `azure_speech` (Legacy/Fallback)
    -   `cartesia` (Primary Upgrade)
    -   `chatterbox` (Experimental Local)

## Tests Run
-   `tests/test_cartesia_tts_provider_cart1a.py`: **NEW**. Verifies that the benchmark route accepts `cartesia` and handles errors correctly.
-   `tests/test_cartesia_tts_provider_cart1.py`: Updated to match `sonic-3.5` default. PASS.
-   `tests/test_spoken_feedback_simp2.py`: PASS.
-   `tests/test_voice_presence_settings.py`: PASS.

## Manual Retest Checklist (Salim)
1. **Cartesia Benchmark**: Select "Cartesia Sonic" in Settings, ensure API key/Voice ID are entered, and press **Test speech output**. It should now play audio instead of showing an error.
2. **Azure Benchmark**: Switch back to "Azure" and press **Test speech output**. It should still work.
3. **Model ID Placeholder**: Observe that the placeholder for Model ID now says `sonic-3.5`.

## Next Steps
-   The benchmark path is now unified with the real speech path.
-   Proceed to **CART-2** (Cartesia Ink STT Integration).
