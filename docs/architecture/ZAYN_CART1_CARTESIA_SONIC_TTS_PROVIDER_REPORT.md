# ZAYN CART-1: Cartesia Sonic TTS Provider Report

## Why Cartesia was added
Cartesia Sonic was added as a high-performance, low-latency text-to-speech provider to improve Zayn's responsiveness and naturalness in spoken interactions. It serves as the primary upgrade path for Zayn's "mouth," while Azure Speech remains available as a reliable fallback.

## Implementation Details

### Official Cartesia Docs Checked
- **Endpoint**: `https://api.cartesia.ai/tts/bytes` (REST/POST)
- **Model**: `sonic-english` (default) and `sonic-multilingual` supported.
- **Auth**: `X-API-Key` header with `Cartesia-Version: 2024-06-10`.
- **Format**: MP3 supported with configurable sample rate.

### Settings Added
- `tts.provider`: New option `"cartesia"`.
- `tts.cartesia`:
    - `api_key`: Masked in public settings.
    - `model_id`: Defaults to `sonic-english`.
    - `voice_id`: User-configurable (Default provided).
    - `output_format`: Defaults to `mp3` for Tauri compatibility.
    - `sample_rate`: Defaults to `44100`.

### Backend Provider (`engine/tts/cartesia_service.py`)
- Implemented `CartesiaTTSService` using `requests`.
- Handles `generate_segment_audio`, `generate_benchmark_audio`, and `generate_message_audio`.
- Maps errors to user-friendly messages: `authentication failed`, `rate limit exceeded`, `timeout`, etc.
- Ensures no API keys are logged or returned in error payloads.

### UI Changes (`AppSettingsModal.tsx`)
- Added **Speech Output Provider** selector.
- Dynamically shows Azure or Cartesia configuration based on selection.
- Updated **Voice Status** card to show "Sonic Ready" or "Sonic Missing".
- Updated **Test speech output** to correctly use the configured Cartesia voice ID.

### Real Spoken Feedback Integration
- Integrated into `engine/tts/service.py` dispatch logic.
- Real command results (e.g., "Open Reader") will now use Cartesia if selected and configured.
- `useVoicePresenceSpeech` hook updated to verify Cartesia readiness before attempting speech.

## Fallback & Safety
- **Azure/OpenAI Regression**: Verified that keeping Azure as the provider still works perfectly.
- **Cartesia Failure**: If Cartesia is selected but unconfigured or fails, the UI shows a clear error, and the visual command result still completes without locking the app.
- **OpenAI Transcription**: Unchanged; push-to-talk still uses OpenAI Whisper.

## Tests Run
- `tests/test_cartesia_tts_provider_cart1.py`: PASS (Mocked network calls, verified error mapping and metadata).
- `tests/test_spoken_feedback_simp2.py`: PASS (Regression).
- `tests/test_voice_presence_settings.py`: PASS (Verified new schema and env overrides).
- `npm run build`: PASS (Verified TypeScript type safety).

## Manual Retest Checklist (Salim)
1. **Azure Check**: Ensure Azure still works when selected.
2. **Cartesia Setup**: Switch to Cartesia, enter API key and Voice ID. Verify "Sonic Ready" appears.
3. **Test Speech**: Press "Test speech output" and hear the Cartesia voice.
4. **Command Check**: Run "Open Reader" with Cartesia selected. Verify it speaks back correctly.
5. **Failure Check**: Remove the Cartesia API key and verify a clear error message appears in Settings.

## Next Steps (CART-2)
- Add Cartesia Ink STT for faster push-to-talk transcription.
- Maintain OpenAI as fallback.
