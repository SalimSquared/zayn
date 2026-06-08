# ZAYN VOICE-RESET-1: Replace Active Voice System with Cartesia-Only Voice

## Goal
The goal of this phase was to strip away the accumulated complexity of the voice layer (OpenAI, Azure, VAD, multi-turn conversation modes) and replace it with a single, highly reliable, Cartesia-only pipeline. This ensures Zayn has "one mouth and one set of ears" that work predictably for the user.

## Implementation Details

### 1. Backend: Forced Cartesia Migration
-   **`local_settings.py`**: Added migration logic to `get_settings` that forcibly sets the TTS and STT providers to `cartesia`. Legacy providers (OpenAI, Azure) are still in the codebase but are detached from the active runtime paths.
-   **`transcription.py`**: Simplified to only allow Cartesia Ink transcription. Removed the legacy provider selector logic from the active path.
-   **`service.py` (TTS)**: Simplified to only allow Cartesia Sonic for speech generation. All multi-chunk and segment audio now flows through Cartesia exclusively.

### 2. Frontend: Simplified Manual Flow
-   **New Hook `useVoiceV2Cartesia.ts`**: Implemented a minimalist `MediaRecorder` hook. It handles manual `start()` and `stop()` without any VAD (Voice Activity Detection) complexity.
-   **Manual Flow**: 
    1.  User clicks **Talk**.
    2.  User speaks.
    3.  User clicks **Stop**.
    4.  Audio is transcribed via Cartesia Ink.
    5.  Transcript appears inline with a **Send** button.
    6.  User clicks **Send** to execute the command.
-   **Removed Complexity**: Deleted `AskZaynInput.tsx`, `CompanionCommandInput.tsx`, `VoicePushToTalkButton.tsx`, and `WakeTranscriptPreview.tsx`. These are replaced by simple buttons and inline textareas.

### 3. UI Cleanup
-   **Settings**: Redesigned the Voice section to only show Cartesia configuration. OpenAI and Azure are no longer visible in the normal UI.
-   **Home & Companion**: Replaced the "Start Conversation" button with a simple, high-contrast **Talk** button that toggles to a red **Stop** button.
-   **Acknowledgements**: Removed early spoken acknowledgements like "one sec" or "wait a second". Zayn now only speaks the actual result of a command.

### 4. Diagnostics & Safety
-   Added a **Cartesia Voice Diagnostics** panel in Settings (Advanced) showing active endpoints and models.
-   Maintained the **"No Silent Fallback"** policy: If Cartesia fails, a clear error is shown; Zayn will not silently fall back to legacy providers.

## Verification

### Automated Tests
-   `tests/test_voice_reset_cartesia_only.py`: **NEW**. Verifies backend forces Cartesia and ignores legacy settings.
-   `tests/test_cartesia_provider_propagation_cart1c.py`: Updated to verify forced Cartesia policy.
-   All 21 voice/Cartesia integration tests: **100% PASS**.

### Manual Verification Checklist
1. **Talk**: Click the button on Home or Companion. It should turn red and say "Stop".
2. **Stop**: Speak a command and click Stop. Transcription should happen immediately.
3. **Send**: Review the transcript and click Send. The command (e.g., "Open Reader") should execute.
4. **Speech**: Zayn should answer visually and speak the result using Cartesia Sonic.
5. **No Clutter**: Settings should no longer show OpenAI or Azure selectors.

## Rollback Instructions
To revert this reset and return to the multi-provider system:
`git reset --hard 79e0b9c`

**Commit Hash**: `7ad7da8`
