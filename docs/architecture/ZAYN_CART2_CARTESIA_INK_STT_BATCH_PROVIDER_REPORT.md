# ZAYN CART-2: Cartesia Ink STT Batch Provider Report

## Goal
The goal of Phase CART-2 was to add **Cartesia Ink** as a new speech-to-text (STT) provider for Zayn's push-to-talk transcription flow. This provides a high-performance, low-latency alternative to OpenAI Whisper for batch transcription.

## Implementation Details

### Official Cartesia Docs Checked
- **Endpoint**: `https://api.cartesia.ai/audio/transcriptions` (REST/POST)
- **Model**: `ink-2` (latest recommendation) and `ink-whisper` supported.
- **Auth**: `Authorization: Bearer <API_KEY>` with `Cartesia-Version: 2025-04-16`.
- **Format**: `multipart/form-data` with `file`, `model`, and `language` fields.

### Settings Added
- `voice_input.voice_transcription_provider`: Added `"cartesia"`.
- `voice_input.cartesia`:
    - `api_key`: Masked in public settings. Falls back to `tts.cartesia.api_key` if not provided.
    - `model_id`: Defaults to `ink-2`.
    - `language`: Defaults to `en`.

### Backend Provider (`engine/voice/cartesia_stt_provider.py`)
- Implemented `CartesiaSTTProvider` using `urllib` for consistency with existing OpenAI provider.
- Handles `transcribe` requests with robust error mapping (`unauthorized`, `rate_limited`, `timeout`).
- Returns normalized `TranscriptResult` compatible with the existing frontend preview logic.
- Includes `provider_requested` and `provider_used` metadata for transparency.

### UI Changes (`AppSettingsModal.tsx`)
- Added **Transcription Provider** selector in the Voice settings.
- Dynamically shows OpenAI or Cartesia Ink configuration based on selection.
- Added language and model fields for Cartesia Ink.
- Improved the **Transcription Status** display to show which provider is active.

### Safety & Stability
- **Transcript Preview**: Safety is preserved; Zayn still shows the transcription for review before executing any command.
- **Fallbacks**: No silent fallbacks. If Cartesia is selected and fails, a clear Cartesia error is shown.
- **Audio Compatibility**: Verified that current frontend audio formats (`webm`, `wav`) are passed through to the provider.

## Tests Run
- `tests/test_cartesia_stt_provider_cart2.py`: **NEW**. Verifies successful transcription, error mapping, and status reporting.
- `tests/test_cartesia_provider_propagation_cart1c.py`: PASS.
- `tests/test_spoken_feedback_simp2.py`: PASS.
- `npm run build`: PASS.

## Manual Retest Checklist (Salim)
1. **OpenAI Check**: Set provider to OpenAI and verify push-to-talk still works.
2. **Cartesia Setup**: Switch to **Cartesia Ink** in Settings -> Voice. Verify your API key is recognized (it can share the same key as the voice output).
3. **Ink Transcription**: Use push-to-talk and say "Open Reader". Verify the transcript appears quickly and is accurately labeled as coming from **Cartesia Ink**.
4. **Command Execution**: Press **Send** and verify the command executes correctly.
5. **Language Check**: Change language to another supported code (e.g., `fr` or `es`) if desired and verify.

## Next Steps
- Proceed to **CART-2B** or **CART-3** to reduce voice UX friction (e.g., auto-send for safe commands) now that transcription is faster.
