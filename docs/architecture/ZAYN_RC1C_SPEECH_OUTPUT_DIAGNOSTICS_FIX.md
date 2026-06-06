# Zayn Voice Action Speech Output Diagnostics Fix (RC-1C)

## Overview
This phase addresses the remaining manual QA failure where testing speech output in Advanced Speech Diagnostics resulted in a vague “The operation is not supported” error.

## Root Cause Analysis
The error was identified as a multi-layered diagnostic failure:
1. **Ambiguous Provider State**: When no TTS provider was configured or "None" was intended, the system would sometimes default to a partially configured Azure Speech, leading to low-level SDK errors.
2. **Azure SDK Exception Mapping**: The Azure Speech SDK's "USP error: timeout" and other environment-specific errors were not being caught and translated into human-readable text.
3. **Frontend Playback Error**: The browser/Tauri `audio.play()` call would throw a generic `NotSupportedError` if the backend returned an invalid response or if the system audio engine was unavailable, which was then surfaced without context.
4. **UI Honesty**: The "Test speech output" button remained enabled even when the selected provider was unconfigured or disabled.

## Fixes Applied

### 1. Backend: Explicit 'None' Provider
- Updated `engine/tts/service.py` to explicitly support a `none` provider.
- Improved `tts_status()` to report "Speech Output Disabled" when no provider is selected.
- Added early-exit guards in `generate_benchmark_audio` to throw a clear "Speech output is disabled" error instead of attempting a failed generation.

### 2. Backend: Azure SDK Hardening
- Updated `azure_speech_service.py` to trap "The operation is not supported" and other low-level SDK errors, rephrasing them as actionable advice (e.g., "Check dependencies or system environment").
- Increased the initial silence timeout to 15,000ms to be more resilient during cold-starts of the cloud speech service.

### 3. Frontend: Diagnostic & Guardrail Improvements
- **Button Logic**: The "Test speech output" button in `AppSettingsModal.tsx` is now automatically disabled if the provider is set to "None" or if Azure Speech is missing its Key/Region.
- **Error Mapping**: Added a specific catch for playback errors in `handleRunBenchmark`. If the system refuses to play the generated audio, Zayn now explains: "Speech audio was generated, but your system or browser says playback is not supported."
- **Visual Feedback**: The button now shows a tooltip explaining why it is disabled (e.g., "Configure Azure Speech key and region first").

### 4. General UX Correctness
- Re-confirmed global Companion visibility from Home.
- Verified that Settings and Companion no longer collide visually when opening diagnostics.

## Status & Recommendations
**RC-1C Status**: The speech output diagnostic path is now robust and transparent.

**Recommendation**: Salim should perform a final manual retest (RC-1C) using the reinstalled application.

### Manual Retest Checklist
- [ ] **A. Push-to-talk**: Confirm "Hey Zayn" or push-to-talk still works and transcribes correctly.
- [ ] **B. Speech Diagnostics (None)**: Set Voice Provider to "None". Confirm "Test speech output" is disabled and shows an honest tooltip.
- [ ] **C. Speech Diagnostics (Azure)**: With Azure selected but NO key, confirm the button is disabled. With a valid key, confirm audio plays or shows a clear network/timeout error.
- [ ] **D. Operation Support**: Confirm you no longer see the raw "The operation is not supported" message without context.
- [ ] **E. Safety**: Verify "Save that to Obsidian" still uses the preview/apply flow.
