# Cartesia Provider Implementation Plan (CART-0)

## Overview
This document provides the technical blueprint for integrating Cartesia into Zayn's backend and frontend. The integration will follow a modular provider pattern to maintain compatibility with existing Azure and OpenAI services.

---

## 1. Backend Changes

### New Provider Files
-   **`engine/voice/cartesia_tts_service.py`**:
    -   Class `CartesiaTTSService`.
    -   Method `generate_audio(text, voice_id, model)`: Calls `/tts/bytes` or uses the SDK.
    -   Method `get_status()`: Checks configuration (key presence).
-   **`engine/voice/cartesia_stt_service.py`**:
    -   Class `CartesiaSTTService`.
    -   Method `transcribe(audio_bytes)`: Calls `/stt/v1/transcribe`.

### Settings Updates (`engine/settings/local_settings.py`)
-   Add `cartesia` dictionary to `DEFAULT_SETTINGS`:
    ```python
    "cartesia": {
        "api_key": "",
        "tts_model": "sonic-3.5",
        "voice_id": "a0e28292-1339-4d3a-a57c-26ef7aa385f0", # Example Zayn-like voice
        "stt_model": "ink-2",
        "output_format": "mp3"
    }
    ```
-   Update `VALID_PROVIDERS` for TTS and STT.

### API Integration
-   **`engine/tts/service.py`**:
    -   Add `import cartesia_tts_service`.
    -   Update `selected_provider` logic.
    -   Map `cartesia` synthesize calls to the new service.
-   **`engine/voice/transcription.py`**:
    -   Add `import cartesia_stt_service`.
    -   Map `cartesia` transcribe calls.

---

## 2. Frontend Changes

### Type Definitions (`apps/web/src/types.ts`)
-   Update `LocalSettings` interface to include the `cartesia` configuration object.
-   Add `"cartesia"` to `TtsProviderId` and `SttProviderId`.

### API Client (`apps/web/src/api/client.ts`)
-   Ensure `updateSettings` and `getSettings` handle the new nested structure correctly.

### Settings UI (`apps/web/src/components/AppSettingsModal.tsx`)
-   Add Cartesia as an option in the "Transcription Provider" and "Speech Output Provider" dropdowns.
-   Add conditional input fields for `Cartesia API Key`, `Model`, and `Voice ID`.
-   Add "Test Cartesia Speech" button.

---

## 3. Backward Compatibility & Fallback
-   **Safe Initialization**: If `cartesia` is selected but the API key is missing, the backend should return a helpful `missing_config` error rather than crashing.
-   **No Migration Side-effects**: Configuring Cartesia will not delete or overwrite Azure/OpenAI credentials.
-   **UI Honesty**: The "Voice Status" card in Settings will explicitly list Cartesia's readiness separately from Azure.

---

## 4. Testing Strategy
-   **Unit Tests**:
    -   `tests/test_cartesia_tts_service_cart1.py`: Mock the API response and verify correct header/payload formation.
-   **Integration Tests**:
    -   Test the end-to-end PTT loop with Cartesia STT (Phase 2).
    -   Test real command responses with Cartesia TTS (Phase 1).
-   **Manual Retest**:
    -   Verify that "Speak last result" correctly uses the Cartesia voice when selected.
    -   Verify that Stop Speaking works across different provider bitrates/formats.
