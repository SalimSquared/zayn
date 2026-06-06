# Zayn Voice Action Release Candidate Manual QA Fixes (RC-1B)

## Overview
During the initial RC-1H manual QA phase, the following user experience and configuration diagnostic failures were reported. This document tracks the root causes and the targeted fixes applied.

## Fixes

### 1. Settings Save Behavior
**Issue:** After pressing “Save Settings,” the modal stayed open on success.
**Root Cause:** The `handleSave` function in `AppSettingsModal.tsx` did not invoke the `onClose` callback upon successful settings persistence.
**Fix:** Added `onClose()` to the success path of `handleSave`. The modal now automatically dismisses when settings are cleanly saved.

### 2. Companion Visibility on Home
**Issue:** The Companion panel was missing on the Home surface.
**Root Cause:** The `shouldShowCompanion` function in `App.tsx` explicitly returned `false` for the "home" surface (as well as undefined surfaces).
**Fix:** Modified `shouldShowCompanion` to return `true` globally. The Companion is now predictably available from all major surfaces.

### 3. Voice Settings / Companion Collision
**Issue:** Commands like "Show voice settings" caused the app to attempt to display both the Settings Modal and the Companion panel simultaneously, resulting in a conflicting UI state.
**Root Cause:** The `useZaynCommandController.ts` execution logic for `nav.settings`, `voice.show_diagnostics`, and `voice.open_push_to_talk` triggered `openSettingsSection` but did not explicitly hide the active Companion panel.
**Fix:** Integrated `setCompanionOpen?.(false)` into the execution block for all actions that open the Settings modal. Additionally, opening Voice Settings directly from the Companion panel now dismisses the panel first.

### 4. OpenAI Transcription Diagnostics
**Issue:** Push-to-talk failed with a generic “Could not reach OpenAI transcription” message.
**Root Cause:** The `urllib.error.URLError` fallback in `engine/voice/openai_provider.py` swallowed the underlying error reason, and `_map_http_error` did not parse the OpenAI JSON error payload for specific messages (like invalid credentials).
**Fix:** Improved `_map_http_error` to attempt JSON decoding of the HTTP error body to extract specific `error.message` strings. Enhanced the `URLError` handler to surface the underlying `reason` string, providing actionable diagnostics without exposing raw secrets.

### 5. Azure/Microsoft Speech Diagnostics
**Issue:** Azure Speech tests timed out with a cryptic "USP error: timeout waiting for the first audio chunk".
**Root Cause:** The Azure SDK's `SpeechSynthesizer` cancellation handler blindly passed back internal SDK errors. Furthermore, the default connection timeouts were susceptible to premature disconnection during first-chunk buffering.
**Fix:** 
- Updated `_raise_cancelled` in `azure_speech_service.py` to explicitly trap "USP error: timeout" and rephrase it as an actionable user message: "Azure Speech timed out before returning audio. Check key, region, voice, and network."
- Injected `SpeechServiceConnection_InitialSilenceTimeoutMs` (15000ms) into the SDK configuration to provide better resilience for cold-start streaming.
- Disentangled the Voice Test UI in `AppSettingsModal.tsx` to clearly specify "Test speech output" rather than a vague "Test voice".

## Status & Recommendations
**RC-1B Status**: All reported RC-1H manual QA issues have been fixed at the source level. 

**Recommendation**: A secondary human manual QA (RC-1C) is required to verify the installed application against the updated flows.

### Manual Retest Checklist (For Salim)
- [ ] **A. Settings**: Open Settings, toggle a harmless setting, click Save Settings. Confirm the modal closes.
- [ ] **B. Companion**: Open Home. Confirm the Companion is visible or accessible. Open Reader, Projects, Notes, Tasks, and Settings to confirm predictable access.
- [ ] **C. Voice Settings Collision**: Use commands "Open settings", "Show voice settings", and "Show voice diagnostics". Confirm they open Settings without colliding with the Companion panel.
- [ ] **D. OpenAI Transcription**: Use push-to-talk with invalid OpenAI credentials. Confirm an actionable, sanitized error message appears instead of a generic timeout.
- [ ] **E. Azure TTS**: Run the "Test speech output" diagnostic with an invalid Azure key. Confirm a clear error (or actionable timeout string) appears.
- [ ] **F. Safety Regression**: Verify "Save that to Obsidian" still strictly requires the preview/apply confirmation gate.
