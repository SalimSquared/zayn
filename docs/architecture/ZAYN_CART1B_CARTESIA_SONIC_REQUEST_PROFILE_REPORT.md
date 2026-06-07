# ZAYN CART-1B: Cartesia Sonic Request Profile Report

## Goal
The goal of Phase CART-1B was to align Zayn's Cartesia Sonic TTS request shape and voice profile with Salim's chosen Cartesia app/API export. This ensures that the high-quality voice settings selected in the Cartesia dashboard are faithfully reproduced within Zayn.

## Changes

### 1. Request Body Alignment
The synthesis request body in `engine/tts/cartesia_service.py` has been updated to match the requested profile:
```json
{
  "model_id": "sonic-3.5",
  "transcript": "<text>",
  "voice": {
    "mode": "id",
    "id": "7cf0e2b1-8daf-4fe4-89ad-f6039398f359"
  },
  "output_format": {
    "container": "wav",
    "encoding": "pcm_s16le",
    "sample_rate": 44100
  },
  "language": "en",
  "generation_config": {
    "speed": 1,
    "volume": 1
  }
}
```

### 2. API Version Upgrade
The `Cartesia-Version` header now defaults to `2026-03-01`, as specified in the export sample.

### 3. Default Voice ID
The default voice ID has been updated to `7cf0e2b1-8daf-4fe4-89ad-f6039398f359`. Existing user settings are preserved, but new or unconfigured installs will use this high-quality recommendation.

### 4. Output Format Switch (MP3 -> WAV PCM)
Cartesia output now defaults to **WAV PCM 16-bit 44.1 kHz**. This matches the requested high-fidelity profile. The backend correctly returns `audio/wav` and `.wav` files, and `audio_store` has been verified to handle these correctly.

### 5. Configurable Tuning
New settings for `speed` and `volume` have been added to the Cartesia configuration. These are exposed in the **Advanced Voice Diagnostics** section of the Settings modal. Changing these values will automatically clear the local audio cache for Cartesia to ensure new clips are generated with the updated tuning.

## Implementation Verification

### Backend
-   `engine/tts/cartesia_service.py`: Updated synthesis logic and metadata.
-   `engine/settings/local_settings.py`: Updated `DEFAULT_SETTINGS` and environment overrides.
-   `engine/api/routes/tts.py`: Unchanged (already supports `.wav` via `_audio_media_type`).

### Frontend
-   `AppSettingsModal.tsx`: Added recommended voice ID help text and Advanced Tuning section.
-   `types.ts`: Updated `LocalSettings` interface.

## Tests Run
-   `tests/test_cartesia_tts_provider_cart1b.py`: **NEW**. Verifies the new request shape, headers, and metadata.
-   `tests/test_cartesia_tts_provider_cart1.py`: Updated. PASS.
-   `tests/test_cartesia_tts_provider_cart1a.py`: Updated. PASS.
-   `npm run build`: PASS.

## Manual Retest Checklist (Salim)
1. **Recommended Voice**: Open Settings -> Voice. See the recommended voice ID hint.
2. **Advanced Tuning**: Scroll to Advanced Diagnostics -> Cartesia Sonic Tuning. Verify speed and volume can be adjusted.
3. **WAV Playback**: Press "Test speech output". Verify you hear high-quality WAV audio.
4. **Command Check**: Run "Open Reader". Verify spoken feedback works with the new profile.

## Next Steps
-   Proceed to **CART-2** (Cartesia Ink STT Integration) to speed up transcription.
