# ZAYN CART-2B-HOTFIX: Conversation Capture Timeout Fix Report

## Problem Statement
After Phase CART-2B introduced the new "Start Conversation" button, users reported that clicking the button often resulted in a "Timed out" state without transcribing anything. The UI would show "Listening..." then "Timed out", and the Companion panel would say "Idle...".

## Root Cause Analysis
1.  **Strict VAD Threshold**: The `useWakeCommandCapture` hook, which powers the microphone recording, relies on Voice Activity Detection (VAD) with an RMS threshold (`SPEECH_THRESHOLD`). If the user spoke quietly or the microphone input was low, the RMS never exceeded `0.02`, so the system never officially registered `hasSpeech = true`.
2.  **Short Initial Timeout**: Because `hasSpeech` never became true, the 5-second `initialSilenceTimeoutMs` (inherited from `followupIdleTimeoutMs`) triggered, immediately cancelling the capture and destroying the audio blob before transcription could occur.
3.  **Missing Manual Endpoint**: The "Start Conversation" button became disabled while listening, preventing the user from manually stopping the recording and forcing it to transcribe what it heard.

## Fix Details

### 1. Increased Sensitivity & Timeouts
-   **VAD Sensitivity**: Lowered `SPEECH_THRESHOLD` from `0.02` to `0.005` in `useWakeCommandCapture.ts` to make speech detection much more reliable for standard laptop microphones.
-   **Manual Timeout Override**: Updated `startManualConversation` in `useWakeWordPresence.ts` to pass a `30000` (30 seconds) override for the initial silence timeout. When the user explicitly clicks the button, the system will now patiently wait up to 30 seconds for speech before timing out, rather than rushing to cancel after 5 seconds.

### 2. "Stop & Send" Functionality
-   **Button State**: The `CompanionPanel.tsx` and `HomeCommandCenter.tsx` buttons now dynamically switch to a red **"Stop & Send"** state when Zayn is actively listening.
-   **Forced Endpointing**: Clicking "Stop & Send" invokes the new `forceEndpoint` method, which immediately stops the capture, packages the recorded audio blob (bypassing VAD silence requirements), and pushes it to Cartesia Ink for transcription.

## Implementation Verification
-   **Frontend Build**: `npm run build` completed successfully.
-   **Desktop App Build**: Re-built and installed the Tauri app to `/Applications/Zayn.app`.

## Manual Retest Checklist (Salim)
1. **Patience**: Click "Start Conversation". You now have up to 30 seconds to start speaking before it times out.
2. **Sensitivity**: Speak normally. Zayn should detect the speech and automatically endpoint after 1.8 seconds of silence.
3. **Stop & Send**: Click "Start Conversation", speak a quick command, and immediately click the red "Stop & Send" button. Zayn will instantly transcribe and execute without waiting for silence.

**Commit Hash**: `79d0944`
