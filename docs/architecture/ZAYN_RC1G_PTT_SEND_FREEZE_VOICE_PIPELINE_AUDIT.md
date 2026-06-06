# Zayn Voice Action Push-to-Talk Send Freeze Audit (RC-1G)

## Overview
This phase addresses a critical release-blocking bug where pressing “Send to Zayn” in the transcript preview caused the entire application to freeze.

## Root Cause Analysis
The investigation identified several contributing factors to the UI thread hang:
1. **Unstable Callback Closures**: In `CompanionShell.tsx`, the `onEvent` and `onActionResult` callbacks were created as inline functions on every render. These were passed deep into the command controller and routing logic, causing redundant re-renders and potentially unstable dependency chains in effects.
2. **Concurrent Speech Overlap**: `useVoicePresenceSpeech.ts` did not have a lock to prevent multiple `speakText` requests from overlapping. When a command triggered multiple events (e.g., "Understanding" then "Executing" then "Succeeded"), the TTS engine could be hit with multiple rapid-fire requests.
3. **Blocking Audio Playback**: The `audio.play()` promise was awaited without a timeout. If the browser or WebView blocked the audio start (e.g., due to an interrupted audio context), the promise could hang, keeping the command controller in its `isRunning` state indefinitely.
4. **Recursive Command Execution**: Planning steps in `useZaynCommandController.ts` were calling `executeAction` recursively while already inside a `finally` block of a previous execution, potentially confusing React's state management during high-churn voice turns.

## Fixes Applied

### 1. Command Controller Hardening
- **Routing Lock**: Added an `isRoutingRef` to `useZaynCommandController.ts` to strictly prevent duplicate command submissions while a route is being determined.
- **Execution Watchdog**: Added a 60-second safety watchdog to `executeAction`. This ensures the system logs a warning and prevents indefinite "Thinking" states if a backend call hangs.
- **Dependency Stability**: Added `onEvent` and `onActionResult` to the dependency arrays of all major hooks, ensuring closures remain fresh without being unstable.

### 2. Speech Pipeline Resilience
- **Concurrency Lock**: Added an `isProcessingRef` to `speakText`. If a new speech request arrives while one is already being generated, the second is safely ignored with a warning.
- **Playback Timeout**: Wrapped `audio.play()` in a `Promise.race` with a 5-second timeout. If the WebView fails to start playback within 5 seconds, the engine throws a non-blocking error and clears the "Speaking" state.
- **Hard Cleanup**: Ensured `audio.src = ""` and `audioRef.current = null` are set during `stopSpeaking` to fully release system resources.

### 3. State Synchronization
- **Memoized Callbacks**: Wrapped `handleEvent` and `handleActionResult` in `useCallback` within `CompanionShell.tsx`. This stabilizes the props passed to the command controller and prevents unnecessary re-renders of the Companion panel during active turns.

## Status & Recommendations
**RC-1G Status**: The command submission and speech feedback path is now asynchronous, timeout-bounded, and collision-resistant.

**Recommendation**: Salim should perform a secondary manual retest (RC-1G) using the reinstalled application.

### Manual Retest Checklist
- [ ] **A. Freeze Regression**: Press Push-to-Talk, say "Open Reader", and click "Send to Zayn". Confirm the app stays responsive and opens the Reader.
- [ ] **B. Concurrent Commands**: Rapidly click "Send to Zayn" or send multiple text commands. Confirm Zayn handles them sequentially or ignores duplicates without freezing.
- [ ] **C. Spoken Feedback**: Verify spoken acknowledgments (e.g., "Done", "Opening Reader") play correctly or fail non-blockingly.
- [ ] **D. State Recovery**: If a speech error occurs, confirm the Companion orb returns to the "Listening" or "Idle" state correctly.
