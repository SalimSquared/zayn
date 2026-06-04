# Zayn Voice Presence Architecture Audit

## 1. Executive Summary

This document outlines the architectural transition from Zayn's current push-to-talk capability to a true "Hey Zayn" voice presence layer. 

While the push-to-talk mechanic will remain available as a highly explicit, privacy-forward interaction method, the target is to build an always-ready, locally-woken assistant. To achieve this safely:
- The first implementation should utilize an **in-app wake mode**, requiring Zayn to be the active/focused application, rather than a global background mode.
- **Local wake detection** must occur entirely on-device, capturing no ambient audio to the cloud until the wake word is confirmed.
- Zayn must **never stream ambient audio to the cloud** continuously.
- To prevent self-triggering and feedback loops, **Zayn's TTS playback must pause wake detection and command listening**.

## 2. Current Voice Architecture Inventory

Zayn's current voice architecture is built around an explicit push-to-talk workflow:
- **Frontend Hook/Component Flow:** `usePushToTalkRecorder` manages the MediaRecorder lifecycle, wired to `VoicePushToTalkButton`.
- **Transcript Preview:** Transcripts are generated and passed to `CompanionCommandInput` or directly submitted, depending on the mode.
- **Provider Settings:** `AppSettingsModal` and `local_settings.py` manage the transcription provider (currently mostly OpenAI).
- **Backend Transcription Route:** `engine/api/routes/voice.py` and `engine/voice/transcription.py` handle audio blobs sent from the frontend.
- **TTS Route:** `engine/api/routes/tts.py` and `engine/tts/service.py` handle text-to-speech generation, primarily using Azure currently.
- **Command Controller Integration:** Transcripts are fed into `useZaynCommandController.ts` or `askZaynRouter.ts` for intent resolution.
- **Action Registry:** The newly integrated `actionRegistry.ts` and `actionExecution.ts` map intentions to previewable or executable actions.

**Push-to-Talk Boundary:** Push-to-talk currently starts when the user explicitly clicks and holds the button in the UI. It ends when the button is released, at which point the blob is sent to the backend for transcription.

## 3. Gap Analysis Against Voice Presence Target

Comparing the current push-to-talk implementation to the target flow (`wake_listening → wake_detected → greeting → command_listening → speech_detected → endpoint_waiting → transcribing → understanding → planning → acting → awaiting_confirmation → speaking → followup_listening`), we identify significant gaps:

- **Missing Frontend State:** No global `CompanionVoiceState` (like `wake_listening`, `speaking`, `endpoint_waiting`). The `usePushToTalkRecorder` is too localized to a button.
- **Missing Backend Support:** No streaming WebSocket for interim transcripts or progress events. `/ws/voice` does not exist. No VAD or silence endpointing logic.
- **Missing Settings:** No device/mic selection. No wake word toggle. No TTS greeting cache logic.
- **Missing Events:** No event bus for coordinating UI states (e.g., orb pulsing) with TTS playback and action progress.
- **Risk Level:** **High**. Transitioning from explicit click to continuous VAD/Wake detection introduces state drift risks, audio feedback loops, and significant privacy concerns if misconfigured.

## 4. Proposed Voice Presence State Machine

A strongly typed state machine is required to manage the mic, UI, and TTS.

- **`off`**: Mic disabled. UI collapsed/idle. No TTS. Wake detection off.
- **`ready`**: Companion shell open. Mic off. UI idle.
- **`wake_listening`**: Local engine listening. UI idle. TTS off. Transition: Wake word detected.
- **`wake_detected`**: Wake recognized. Transition: Move immediately to `greeting`.
- **`greeting`**: Plays cached TTS greeting. UI shows listening indicator. Mic paused. Transition: TTS finishes.
- **`command_listening`**: Mic active. VAD active. UI pulsing. Transition: Speech detected. Max timeout: 30s.
- **`speech_detected`**: Interim transcripts. UI pulsing. Transition: Silence detected.
- **`endpoint_waiting`**: 1.5–2s silence detected. Transition: Finalize recording.
- **`transcribing`**: Cloud STT processing. UI: "transcribing...".
- **`understanding`**: Routing intent. UI: "thinking...".
- **`planning`**: DeepSeek preparing actions.
- **`acting`**: Executing registry actions.
- **`awaiting_confirmation`**: Action requires user approval. UI: Action Card. TTS: "Should I do this?".
- **`speaking`**: TTS playing. **Wake detection MUST be off.**
- **`followup_listening`**: Mic active for 3-4s after speaking. Transition: Silence/Timeout -> `sleeping`.
- **`error`**: UI error state.
- **`sleeping`**: Returns to `ready` or `wake_listening`.

## 5. Voice Presence Event Model

To decouple the UI from long-running tasks, a typed WebSocket event model is required:

- **`voice.presence.ready`**: Source: Client. Payload: empty.
- **`voice.wake.listening`**: Source: Client.
- **`voice.wake.detected`**: Source: Client/Sidecar. Payload: `{ engine, confidence }`.
- **`voice.greeting.started`**: Source: Server.
- **`voice.command.listening`**: Source: Client.
- **`voice.speech.started`**: Source: Client (VAD).
- **`voice.speech.ended`**: Source: Client (VAD silence).
- **`voice.transcription.started`**: Source: Server.
- **`voice.transcription.completed`**: Source: Server. Payload: `{ text, provider }`.
- **`voice.intent.understanding`**: Source: Server.
- **`voice.action.planning`**: Source: Server.
- **`voice.action.progress`**: Source: Server. Payload: `{ message, percent }`.
- **`voice.confirmation.required`**: Source: Server. Payload: `{ action_id, preview }`.
- **`voice.tts.started`**: Source: Server/Client.
- **`voice.tts.finished`**: Source: Client.
- **`voice.followup.listening`**: Source: Client.
- **`voice.error`**: Source: Client/Server.
- **`voice.sleeping`**: Source: Client.

*These events should be session-local and not persisted to SQLite, unlike conversation history.*

## 6. Dedicated Mic + Device Selection Plan

To be reliable, Zayn must know which microphone to use, especially if the user has a desk mic and webcam mic.

- **Current State:** The frontend likely relies on the browser's default `navigator.mediaDevices.getUserMedia()`.
- **Design:**
  - Add an input device selector to `AppSettingsModal`.
  - Save `preferred_mic_id` and `preferred_mic_label` to `local_settings.json`.
  - Fallback to the system default if the preferred device disconnects.
  - Display clear UI copy: "Zayn is listening through [Mic Name]".
- **Files Involved:** `AppSettingsModal.tsx`, `voiceTypes.ts`, `usePushToTalkRecorder.ts`, `local_settings.py`.

## 7. Wake Word Provider Options

*Architectural evaluation only.*

- **A. Browser/Web frontend wake detector (e.g., Picovoice Porcupine Web):** High feasibility. Easy to package via npm. Runs entirely in the Tauri WebView. Excellent privacy.
- **B. Tauri/Rust wake detector:** High performance, lower CPU. Harder to wire cross-platform audio streams to the WebView.
- **C. Python sidecar wake detector (e.g., openWakeWord):** Heavy. Requires shipping larger Python binaries and complex audio routing.
- **D. External/native helper process (e.g., Apple Speech APIs):** Very native, but ties Zayn strictly to macOS APIs, making future cross-platform Tauri builds harder.

**Recommendation:** Approach A (Web-based Porcupine or similar ONNX-based web VAD/Wake engine) is the best first prototype. It keeps audio routing entirely within the React context, simplifying the architecture significantly.

## 8. Voice Activity Detection / Endpointing Plan

*Architectural evaluation only.*

After a wake cue, Zayn needs to know when the user stops speaking.
- **Design:** Use a WebAudio AudioWorklet or an npm VAD package inside `useCompanionVoice.ts`. It will monitor decibel thresholds and frequency.
- **Endpointing:** Wait for 1.5 to 2.0 seconds of sustained silence before firing `voice.speech.ended`.
- **Failsafe:** If the room is too noisy, the max command length should hard-cap at 30 seconds. The user can also click a "Stop Listening" button.

**Recommendation:** Implement VAD in the frontend React layer (WebAudio) to avoid streaming raw PCM chunks over WebSockets to Python just to detect silence.

## 9. Greeting and Acknowledgement System

Zayn must feel immediately responsive.
- **Design:** Use deterministic, pre-generated TTS audio files (or cached blobs) for common phrases.
- **Wake Greetings:** "Yeah?", "I'm here.", "Go ahead."
- **Command Acknowledgements:** "On it.", "Got it."
- **Progress Phrases:** "Searching the project...", "Drafting that note..."
- **Error/Completion:** "Done.", "I hit a snag."
- **Execution:** These phrases map to static constants. When `wake.detected` fires, React immediately plays a cached greeting `AudioBuffer`. DeepSeek is NEVER called for a greeting. DeepSeek Flash is only used for intent resolution and answering actual questions.

## 10. TTS Feedback Loop Protection

If Zayn is speaking, the microphone will pick up Zayn's own voice, leading to catastrophic feedback loops.
- **Rules:**
  1. When `voice.tts.started` fires, the `CompanionVoiceManager` MUST disable the VAD and Wake Word detector.
  2. The `MediaRecorder` or WebAudio context should be completely paused.
  3. When `voice.tts.finished` fires, wait 200ms, then resume `followup_listening` or `wake_listening`.
  4. No barge-in for the V-1 to V-3 phases.

## 11. Action Registry / Execution Integration

Voice commands will naturally map to the newly added `actionRegistry.ts` and `actionExecution.ts`.
- **Flow:** Transcript -> `useZaynCommandController` -> `askZaynRouter` (DeepSeek) -> JSON Action Proposal -> `actionExecution.ts`.
- **Confirmations:**
  - *Transcript Confirmation:* Used for low-confidence wake/VAD captures. (User must verify the text before routing).
  - *Action Confirmation:* Required for ALL writes (Obsidian, tasks, external APIs). Zayn UI displays an `ActionPreviewCard`. Zayn TTS says: "Should I do this?"
  - *High-confidence read-only actions* (e.g., "Open the Abbasid project") can execute immediately.

## 12. UI/UX Placement

- **Companion Orb:** Sits in the `CompanionShell`. Pulses blue when listening, purple when thinking.
- **Event Chips:** Small, transient text below the input: "Zayn is listening...", "Reading 3 sources...".
- **Settings:** A new "Voice Presence" tab in `AppSettingsModal`.
- **Mic Indicator:** A clear, undeniable visual cue that the mic is hot.

## 13. Privacy / Retention Model

- **Settings required:**
  - Voice Presence: Enabled/Disabled.
  - In-app Wake Word: Opt-in.
  - Cloud Transcription: Explicitly states "Audio only sent after wake word".
  - Audio Retention: Delete immediately, keep for session, or save to log.

## 14. Implementation Phase Plan

- **V-2: Dedicated Mic + Voice Presence Settings**
  - *Goal:* Enumerate devices, select a dedicated mic, and save to settings.
  - *Files:* `AppSettingsModal.tsx`, `local_settings.py`, `usePushToTalkRecorder.ts`.
- **V-3: In-App “Hey Zayn” Wake Prototype**
  - *Goal:* Add an offline web-based wake word engine that only runs when the app is focused.
- **V-4: Command Capture After Wake with VAD**
  - *Goal:* Replace explicit button release with silence endpointing.
- **V-5: Short Acknowledgement + Action Event Stream**
  - *Goal:* Add the typed WebSocket and cached TTS greetings.
- **V-6: Spoken Results + Follow-Up Listening**
  - *Goal:* Play LLM TTS and keep mic open for 3 seconds after.
- **V-7: Global/Menu-Bar Hey Zayn**
  - *Goal:* Tauri permissions for background macOS listening.
- **V-8: Voice Research Actions**
  - *Goal:* End-to-end voice-driven Obsidian writes via the Action Registry.

## 15. Recommended Immediate Next Build

**Recommended Next Build:** `V-2: Dedicated Mic + Voice Presence Settings`

**Reasoning:** Before introducing complex local VAD or wake word engines, the application must have a stable, user-configurable audio input pipeline. If the user has a studio microphone, "Hey Zayn" will perform infinitely better if locked to that device rather than defaulting to a closed MacBook clamshell mic. Establishing the privacy toggles, device enumeration, and `local_settings.py` updates creates a safe foundation for V-3.