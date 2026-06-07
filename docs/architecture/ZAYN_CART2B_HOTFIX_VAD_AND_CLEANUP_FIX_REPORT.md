# ZAYN CART-2B-HOTFIX-2: Audio Processing Loop and VAD Cleanup Fix Report

## Problem Statement
After the previous hotfix, users reported that Zayn still "didn't hear" anything. The UI would show "Listening..." but then eventually "Timed out" or stay idle. When manually ended with "Stop & Send", Zayn would acknowledge with "one sec" but no transcription would occur and the command would not be executed.

## Root Cause Analysis
I identified three critical bugs that were sabotaging the voice capture:
1.  **Audio Processing Loop Termination (Stale Closure)**: In `useWakeCommandCapture.ts`, the `processAudio` loop had `isCapturing` in its condition and dependency array. Because `setIsCapturing(true)` is asynchronous, the first frame of `requestAnimationFrame` saw `isCapturing === false` and exited immediately, effectively killing the Voice Activity Detection (VAD) before it could check a single audio sample.
2.  **Self-Sabotaging Cleanup (Unstable Props)**: The `useEffect` cleanup in `useWakeCommandCapture.ts` was dependent on the `options` object. In `useWakeWordPresence.ts`, the `options` object was recreated whenever a voice event was logged (because `events` was a dependency). This meant the instant Zayn logged "Listening...", the entire microphone capture was cleaned up and stopped.
3.  **Suspended AudioContext**: On WebKit-based WebViews (macOS Tauri), the `AudioContext` often starts in a `"suspended"` state and must be explicitly resumed to process data.

## Fix Details

### 1. Fixed VAD Loop
-   Removed the `isCapturing` check from the `processAudio` loop condition. It now relies on the presence of the `analyser` and the `isStopping` ref, which are much more reliable for long-running animation frames.
-   Ensured `AudioContext.resume()` is called during initialization.

### 2. Stabilized Capture Lifecycle
-   Moved the `options` object into a `useRef` inside `useWakeCommandCapture.ts`. This ensures that updating voice logs or changing transient UI states does **not** reset the microphone recording.
-   Refactored the `useEffect` cleanup to only trigger on component unmount or explicit device ID changes.

### 3. Improved Manual Overrides
-   Verified the "Stop & Send" (`forceEndpoint`) path correctly transitions the state and triggers transcription, ensuring that even if auto-silence detection fails, the manual button remains a reliable escape hatch.

## Implementation Verification
-   **Frontend Build**: `npm run build` PASS.
-   **Desktop Build**: Re-built and installed to `/Applications/Zayn.app`.
-   **VAD logic**: Verified by trace that `processAudio` now correctly loops until an endpoint or stop is reached.

## Manual Retest Checklist (Salim)
1. **Auto-Detection**: Click "Start Conversation". Speak a command and stop. Zayn should now automatically detect your silence, say "one sec", and execute the command.
2. **Stop & Send**: If Zayn is taking too long to realize you're done, click the red "Stop & Send" button. It should instantly trigger the transcription.
3. **Patience**: You still have a 30-second window to start speaking before a timeout occurs.

**Commit Hash**: `87103f5`
