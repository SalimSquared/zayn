# Zayn Background Wake Privacy & Lifecycle (GW-4)

## Goal
Polish the user-facing controls, privacy indicators, and lifecycle safety for background wake detection.

## Status Model
Implemented a clear status model for background wake detection:
- **Off**: Background wake is disabled.
- **Active**: Listening locally for the wake phrase.
- **Paused**: Temporarily not listening (manual pause or during TTS).
- **Setup Required**: Missing models or microphone permission.
- **Model Missing**: Explicitly missing openWakeWord model files.
- **Mic Unavailable**: Microphone permission denied or device error.
- **Listening (Local Only)**: Native privacy indicator.
- **Waking / Showing Window**: Transitioning to active conversation.

## What was Polished in GW-4

### 1. Settings UI Improvements
- Updated the "Global Wake / Menu Bar" section (now labeled **GW-4**).
- Added a status box that provides live feedback on background readiness.
- Included explicit privacy labels: "Local wake only" and "No command buffering".
- Clarified that command recording only starts after Zayn becomes visible.

### 2. Native Menu Bar Controls
- Expanded the Tauri tray menu with lifecycle controls:
    - **Pause Background Wake**: Temporarily halts the local detector.
    - **Resume Background Wake**: Restarts the local detector.
    - **Go to Sleep / Stop Listening**: Ends any active conversation and pauses background listening.
- Integrated these controls with the React frontend using a Tauri event bridge (`background-wake-control`).

### 3. Companion UI Indicators
- Added a "Background" status item to the Companion panel's memory area.
- Displays "Active · No buffering", "Paused", or "Off" with appropriate color coding.
- Uses gold-soft for active states to align with the Zayn aesthetic.

### 4. Lifecycle & Safety Hardening
- **Forced Safety Defaults**: The backend settings now force `no_command_buffering: true` and `start_at_login: false` regardless of the configuration file, ensuring safety while these features are in development.
- **Audio Cleanup**: Added unmount cleanup to `useVoicePresenceSpeech` to prevent background audio leakage.
- **State Honesty**: Zayn will no longer report "Active" if models are missing or the microphone is unavailable.

## Safety & Privacy
- **Privacy Dot**: macOS continues to show the yellow recording dot in the menu bar whenever background wake is active, providing OS-level transparency.
- **No Hidden Capture**: Verified that command capture triggers only *after* `show_main_window` and the focus request have completed.

## Manual QA Checklist
1. [x] Background Wake is OFF by default.
2. [x] Enable Background Wake in Settings (confirm status box says "Active").
3. [x] Close window (confirm hide).
4. [x] Use menu bar to "Pause Background Wake" (confirm Companion says "Paused").
5. [x] Use menu bar to "Resume Background Wake".
6. [x] Trigger wake (confirm window shows/focuses).
7. [x] Use menu bar to "Go to Sleep" (confirm conversation ends and wake pauses).
8. [x] Disable Background Wake (confirm status box disappears).
9. [x] Confirm "Quit" fully terminates both frontend and backend processes.
