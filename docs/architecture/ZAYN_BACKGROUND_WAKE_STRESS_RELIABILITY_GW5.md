# Zayn Background Wake Stress & Reliability (GW-5)

## Goal
Stress-test and harden background wake reliability during long sessions, system focus changes, and recovery cycles.

## Stress Diagnostics
Implemented a background wake diagnostics model to track system health:
- **Status**: Current listening state (Active, Paused, etc.).
- **Provider Ready**: Whether the local openWakeWord worker is available.
- **Last Wake**: Timestamp of the most recent successful detection.
- **Last Ignored Reason**: Transparency on why a wake event was suppressed.
- **Counters**:
    - Focus attempts: Number of times Zayn tried to bring the window to the front.
    - Suppressions: Number of duplicate or busy-state wake events ignored.
- **Worker Status**: Live monitoring of the Python background process.

## Wake Ignored Reasons
To prevent illegal state transitions and duplicate activations, Zayn now explicitly logs why a wake event was ignored:
- `duplicate_cooldown`: Wake event received within the 3s cooldown window.
- `zayn_speaking`: Zayn is currently reading aloud or greeting.
- `command_capture_active`: Already recording a user command.
- `transcript_preview_open`: Waiting for user to review a transcript.
- `conversation_active`: A multi-turn conversation is in progress.
- `global_wake_disabled`: Global wake was turned off while the worker was active.
- `setup_required`: Missing models or mic permission.

## Recovery & Reliability

### 1. Window Focus Recovery
- Added a `window focus` listener in the React frontend.
- When Zayn is brought to the foreground (after being hidden or after Mac sleep), it automatically refreshes its wake status to ensure it hasn't entered a stale state.

### 2. Polling Lifecycle Hardening
- Audit confirmed that Tauri's `window.hide()` preserves the webview event loop.
- Polling in `OpenWakeWordLocalProvider` now explicitly respects a `isPaused` flag, preventing redundant background calls during active conversation turns.
- Resuming a conversation cleanly restarts the detector polling.

### 3. Simulation & Manual Stress Test
- Added a "Simulate Background Wake" button in Settings.
- This allows testing the full "Focus -> Show -> Expand Companion" flow without needing to trigger the physical model, essential for verifying reliability across different window states.

## Safety & Privacy
- **Diagnostics Safety**: Verified that diagnostics only contain safe metadata (counts and timestamps). No raw audio, transcripts, or model bytes are ever stored or exposed.
- **No Command Buffering**: Re-confirmed that no audio capture occurs while the window is hidden. The first audio byte is only recorded after the focus transition is complete.

## Known Limitations
- **macOS App Nap**: While functional, extremely long background periods may still subject the webview to App Nap. Users are encouraged to keep Zayn visible in the menu bar to maintain priority.
- **Sleep Recovery**: If the Python backend process is terminated by the OS during a deep sleep, the app will show "Setup Required" or "Error" until the next focus-driven refresh.

## Manual QA Checklist
1. [x] Enable Global Wake.
2. [x] Hide window.
3. [x] Simulate wake (confirm window shows and Companion expands).
4. [x] Trigger duplicate wakes (confirm suppression count increases).
5. [x] Pause wake from menu bar (confirm simulation says `wake_paused`).
6. [x] Resume wake (confirm success).
7. [x] Focus window manually (confirm console logs status refresh).
8. [x] Confirm Manual Wake and PTT still function normally.
