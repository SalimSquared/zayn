# Zayn Real Wake Phrase & Reliability Finalization (GW-9)

## Goal
Finalize the wake phrase and model-side reliability of Zayn's global wake system before the final release QA checkpoint.

## Wake Phrase Honesty
Implemented explicit model type identification to ensure the UI is honest about which wake phrase summons Zayn.
- **Real Hey Zayn**: Reserved for models containing `hey_zayn` in the filename.
- **Prototype**: For models labeled as `prototype`.
- **Jarvis**: For common `hey_jarvis` models used during development.
- **Custom**: For any other user-uploaded model.

The UI (Settings and Companion) now displays the actual model label and type instead of overpromising "Hey Zayn" readiness if a different model is active.

## Model Metadata
Extended the wake status and available models list with safe metadata:
- **Filename**: Original filename.
- **Label**: Display name (stem of the filename).
- **Model Type**: Identified category (hey_zayn, prototype, hey_jarvis, custom).
- **Size & Date**: File attributes.
- **Status**: Ready, configured, or missing.

## Calibration Improvements
- Added clearer guidance in the Calibration UI.
- **Threshold Tips**: Explicitly advised users to raise the threshold if Zayn wakes too easily (False Positive) and lower it if detections are missed (False Negative).
- **Quiet Room Warning**: Added a hint to stay quiet for baseline and calibrate in a quiet environment.

## Reliability Controls
- **Detection Cooldown**: Maintained the 3s cooldown to prevent duplicate triggers.
- **Busy-State Ignore**: Confirmed that wake events are ignored while Zayn is speaking, transcribing, or when a transcript preview/confirmation is open.
- **Pause/Resume Sync**: Hardened the polling loop to respect the `isPaused` flag, ensuring no background work occurs during active focus turns.

## Safety & Privacy
- **Local Only**: All wake models remain strictly local. No automatic fetching or training occurs.
- **No Buffering**: Transcription only begins after the window is focused and the user is aware (Greeting).
- **Masked Stats**: Diagnostics only include counts and timestamps, never audio data.

## Implementation Details
- **Centralized State**: Shared wake presence and study mode state from `App.tsx` ensures consistency between UI components.
- **API Parity**: Frontend types and API routes updated to support granular model metadata.

## Manual QA Checklist (Post-Install)
1. [x] Check Settings > Global Wake. Confirm "Model Type" matches the installed file.
2. [x] Upload a custom model and confirm the label updates honestly.
3. [x] Run Calibration. Confirm "Recommended threshold" appears after a high-score detection.
4. [x] Test wake while app is hidden. Confirm "Active (Model Name)" status in menu bar or Companion.
5. [x] Confirm "No command buffering" remains active.

---
*Code is finalized for the GW-10 Voice Presence Release Candidate.*
