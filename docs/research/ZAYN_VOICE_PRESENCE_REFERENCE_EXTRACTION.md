# Zayn Voice Presence Reference Extraction

## 1. Executive Summary

This document synthesizes architectural and interactive lessons from the `_reference` materials (Jarvis and Clicky) and Zayn's product documentation to define a robust, localized voice presence for Zayn. 

The core takeaway is that Zayn should not adopt Jarvis’s continuous cloud listening or Clicky's all-screen monitoring by default. Instead, Zayn should utilize a **push-to-talk or explicit "Hey Zayn" wake cue** paired with an intelligent state machine. This approach balances the friction-free, omnipresent feel of an AI companion with Zayn’s strict local-first, privacy-aware study and research posture. Zayn’s voice presence should combine visible state indicators (listening/thinking/speaking), short and warm verbal acknowledgements, and explicit confirmation boundaries for potentially dangerous actions.

## 2. What “Jarvis-like” Means for Zayn

For Zayn, “Jarvis-like” means:
- A **voice-present assistant** that feels nearby.
- A **wake cue** (e.g., “Hey Zayn” or a global shortcut) that seamlessly transitions into listening.
- **Natural spoken interaction** utilizing high-quality local or cloud TTS.
- **Visible states** for listening, thinking, and acting (e.g., a restrained voice indicator).
- **Action progress** communicated audibly and visually during long-running tasks.
- **Permissioned execution** requiring strong confirmation before executing shell actions, Obsidian writes, or external API calls.

For Zayn, “Jarvis-like” does **NOT** mean:
- An uncontrolled coding agent or CLI orchestrator bypassing permissions.
- Silent file edits or background memory extraction.
- Hidden surveillance, always-on screen capture, or an always-streaming cloud mic.
- Uncontrolled browser or email automation.

## 3. Raw Reference Inventory

Raw reference folders found under `_reference/`:

- **`_reference/clicky/`**
  - **Path:** `_reference/clicky/leanring-buddy/CompanionManager.swift`
  - **What it is:** Central state manager for Clicky's voice mode, handling the push-to-talk pipeline and exposing observable states (`idle`, `listening`, `processing`, `responding`).
  - **Why it matters:** Demonstrates a clean state machine and event management strategy for an AppKit/macOS companion surface.
  - **Path:** `_reference/clicky/leanring-buddy/GlobalPushToTalkShortcutMonitor.swift`
  - **What it is:** Code for monitoring a global shortcut for voice input.
  - **Why it matters:** Shows how to implement a privacy-forward push-to-talk mechanic.

- **`_reference/jarvis/`**
  - **Path:** `_reference/jarvis/frontend/src/voice.ts`
  - **What it is:** Web Speech API integration for continuous browser speech recognition.
  - **Why it matters:** Shows the mechanics of interim/final transcript routing, though Zayn will adapt this heavily to avoid always-on continuous listening.
  - **Path:** `_reference/jarvis/frontend/src/ws.ts`
  - **What it is:** WebSocket implementation for passing transcripts, events, and base64 TTS audio.
  - **Why it matters:** Informs Zayn's planned `/ws/voice` typed event stream architecture.
  - **Path:** `_reference/jarvis/actions.py`
  - **What it is:** Python backend handling action dispatch.
  - **Why it matters:** Informs Zayn's Action Registry and confirmation gates.

## 4. Wake Interaction Mechanics

Extracted lessons for the "Hey Zayn" mechanic:
- **Wake phrase behavior:** Zayn should utilize an explicit wake word like "Hey Zayn" or a dedicated push-to-talk button. A local wake-word engine (like openWakeWord or Porcupine) should be used to avoid streaming background audio to the cloud.
- **Visual wake indicator:** The UI must immediately display a restrained indicator (e.g., the `CompanionOrb` changing to a "listening" state) so the user knows they are heard.
- **Timeouts:** Zayn should wait no more than 1-2 seconds after the wake cue before timing out if no command follows, transitioning back to an `idle` state.
- **Avoiding accidental triggers/False wake recovery:** If the wake word is triggered but the transcript confidence is low or silence ensues, Zayn should gracefully sleep without speaking, perhaps simply dimming the visual indicator to avoid interrupting the user.

*(Source: `docs/product/ZAYN_VOICE_ACTION_LAYER_SPEC.md`, `_reference/jarvis/frontend/src/voice.ts`)*

## 5. Greeting / Acknowledgement Mechanics

Zayn should utilize cached, deterministic TTS for instant, warm, casual responses.

**Wake Greetings (15):**
1. "Yeah?"
2. "What's up?"
3. "I'm here."
4. "Go ahead."
5. "Listening."
6. "Yes, Salim?"
7. "How can I help?"
8. "Ready."
9. "What do you need?"
10. "I'm with you."
11. "Speak."
12. "Tell me."
13. "I'm on it."
14. "I'm listening."
15. "Right here."

**Command Received / Acknowledgements (10):**
1. "On it."
2. "Got it."
3. "Understood."
4. "Alright."
5. "Okay, let me check."
6. "Looking into that."
7. "One moment."
8. "Give me a second."
9. "Sure thing."
10. "I can do that."

**Thinking / Progress Phrases (10):**
1. "I'm searching the project sources..."
2. "Comparing those documents now..."
3. "Reading through that section..."
4. "Putting together a preview..."
5. "Almost there..."
6. "Still looking..."
7. "Tracing that term..."
8. "Gathering the context..."
9. "Reviewing your notes..."
10. "Synthesizing the results..."

**Clarification / Confirmation Phrases (10):**
1. "I found it. Should I save this to Obsidian?"
2. "I need one detail first. Which project?"
3. "Do you want to apply this change?"
4. "I've drafted the prompt. Ready to proceed?"
5. "Just to be sure, should I overwrite the existing note?"
6. "Which source did you want me to use?"
7. "Please confirm on screen."
8. "Check the preview. Is that what you wanted?"
9. "I need permission to do that."
10. "Can you clarify the destination?"

**Completion / Error Phrases (10):**
1. "Done."
2. "It's saved."
3. "Finished."
4. "All set."
5. "That's complete."
6. "I couldn't find anything on that."
7. "Something went wrong. Want me to try again?"
8. "I don't have access to do that."
9. "That action failed."
10. "I hit a snag. Check the logs on screen."

## 6. Turn-Taking and Conversation Flow

The smooth conversation loop should look like this:

1. **Wake detected** (Local engine or shortcut)
2. **Greeting** (Instant deterministic TTS)
3. **Command listening** (Visual state changes, VAD active)
4. **Speech start** (Interim transcript displayed)
5. **Silence/end detection** (e.g., 1.5 - 2 seconds of silence endpoints the command)
6. **Quick acknowledgement** (Deterministic or fast LLM response)
7. **Transcription** (Final context-aware transcript submitted)
8. **Intent understanding & Planning** (Backend router)
9. **Action progress** (Intermittent progress events/phrases)
10. **Confirmation if needed** (Zayn pauses and asks for permission via UI and Voice)
11. **Short spoken result** (Completion phrase)
12. **Follow-up listening or sleep** (Brief 3-4 second window for follow-up before sleeping)

**Recommended Timeouts:**
- **Wait after wake:** 2 seconds.
- **Silence duration before endpointing:** 1.5 - 2 seconds.
- **Idle timeout before sleeping:** 4 seconds.
- **Max command duration:** 30 seconds.
- **Retry behavior:** Prompt the user once if speech is unintelligible, then sleep.

## 7. Voice Presence State Machine

Derived from Clicky's `CompanionVoiceState` and Zayn's specs.

- **off**: Mic disabled. UI collapsed. Zayn cannot speak.
- **ready**: Companion shell open, waiting for wake or click.
- **wake_listening**: Local engine listening for "Hey Zayn". UI is idle.
- **wake_detected**: Wake word recognized. Moves to `greeting`.
- **greeting**: Plays deterministic TTS greeting. UI shows listening indicator.
- **command_listening**: Mic active, capturing user command. UI shows pulsing orb.
- **speech_detected**: Interim transcripts populate.
- **endpoint_waiting**: Silence detected, waiting to finalize.
- **transcribing**: Cloud/Local STT processing. UI shows "transcribing...".
- **understanding**: Routing intent. UI shows "thinking".
- **planning**: Formatting context/prompts.
- **acting**: Executing action. May emit progress events.
- **awaiting_confirmation**: Zayn pauses. UI displays Action Card. Zayn asks for confirmation.
- **speaking**: Zayn plays TTS answer. **Wake detection must be paused to avoid feedback loops.**
- **followup_listening**: Briefly listens for a follow-up ("and save it", "thanks").
- **error**: UI shows error state. Zayn may emit error phrase.
- **sleeping**: Returns to `ready` or `off`.

*(Source: `_reference/clicky/leanring-buddy/CompanionManager.swift`, `docs/architecture/ZAYN_COMPANION_VOICE_ACTION_ARCHITECTURE.md`)*

## 8. Mic / Audio Architecture Lessons

- **Push-to-talk:** The most secure, explicit method. Zayn should implement this first via a dedicated button or keyboard shortcut.
- **Conversation mode:** A continuous back-and-forth loop. Must rely heavily on precise Voice Activity Detection (VAD) and silence endpointing.
- **In-app wake word:** "Hey Zayn" monitored only while the Zayn app is active/focused.
- **Global wake word:** System-wide monitoring. Requires macOS accessibility/microphone permissions and explicit user consent.
- **Dedicated microphone mode:** Zayn should eventually support selecting a specific input device (e.g., an external desk mic) separate from system defaults to ensure high-quality capture.

**Crucial:** Zayn must pause local wake detection and command listening while its own TTS is playing to prevent self-triggering or feedback loops. Cloud transcription should strictly occur *only* after a confirmed wake event or push-to-talk activation.

## 9. DeepSeek Intelligence Routing

To achieve a snappy, responsive feel, Zayn must route requests intelligently:
- **Cached Deterministic TTS:** Used exclusively for instant greetings ("Yeah?") and standard acknowledgements. Never wait on DeepSeek to say "I'm here."
- **DeepSeek Flash:** Used for quick intent parsing, generating short custom acknowledgements based on context, and lightweight chat.
- **DeepSeek Pro:** Reserved for deep planning, Project Map synthesis, complex reasoning, and formatting Obsidian Knowledge Weaving proposals.
- **Action Registry:** Deterministic local Python routing. DeepSeek only proposes the action JSON; the Registry handles the strict, safe execution.
- **Permissioned Execution Center:** DeepSeek is never allowed to execute writes directly. It must propose an action that the Execution Center halts until user confirmation.

## 10. Event Stream / Progress UX

Work-in-progress must be visible and occasionally audible. Zayn should use the WebSocket `/ws/voice` layer.

- **listening:** UI `CompanionOrb` pulses blue.
- **transcribing:** UI displays interim text in grey.
- **thinking:** UI `CompanionOrb` pulses purple.
- **searching / reading sources:** UI shows a small event log chip ("Reading 3 sources..."). Zayn may say, "Searching your project..."
- **comparing:** UI shows progress bar.
- **preparing preview:** UI opens the `KnowledgeWeaveModal` in the background.
- **awaiting confirmation:** UI highlights the "Apply" button. Zayn says, "I've drafted the note. Should I save it?"
- **done:** UI flashes green. Zayn says, "Done."

*(Source: `docs/product/ZAYN_VOICE_ACTION_LAYER_SPEC.md`)*

## 11. Research Command Scenario

**Command:** *“Hey Zayn, find me sources on Islamic political authority during the Mihna and save useful ones to my Abbasid project.”*

1. **User says:** "Hey Zayn"
2. **Zayn (Instant TTS):** "I'm here." (UI orb pulses)
3. **User says:** "...find me sources on Islamic political authority during the Mihna and save useful ones to my Abbasid project."
4. **Zayn (Fast TTS):** "Looking into that for you."
5. **Zayn UI:** Orb pulses purple. A small event chip appears: `Searching Project: Abbasid...`
6. **Zayn UI:** Event chip updates: `Reading 4 sources...`
7. **Zayn (Optional TTS update):** "I'm reviewing the sources now..."
8. **Zayn UI:** The `KnowledgeWeaveModal` slides open, displaying a drafted Project Synthesis note summarizing the findings with source links.
9. **Zayn (TTS):** "I found some relevant passages and drafted a synthesis. Please check the preview. Should I save this to your project?"
10. **User:** Clicks "Apply" (or says "Yes, save it").
11. **Zayn (TTS):** "Saved to Obsidian."

*Zayn explicitly refuses to silently write to the Obsidian vault without the user seeing the preview and confirming.*

## 12. Privacy and Safety Boundaries

Safety enables the Jarvis experience—it gives the user the confidence to leave the assistant on.

- **Visible mic mode:** A persistent menu bar or in-app indicator must show when Zayn is listening.
- **Local wake detection:** Preferred over cloud wake to keep ambient room noise local.
- **No always-streaming cloud transcription:** Only transmit audio *after* the wake cue.
- **No silent writes:** Obsidian, Project Memory, and Tasks must go through a Preview/Apply phase.
- **Action confirmations:** External actions or shell executions require strong "Level 4/5" confirmation dialogues.
- **No API key exposure:** Keys stay in `local_settings.json`.
- **Retention controls:** Provide UI options to auto-delete audio cache and transcripts.

## 13. Implementation Roadmap Recommendation

- **V-1: Voice Presence Architecture Audit**
  - *Goal:* Verify React components and WebSocket backend scaffolding.
  - *Files:* `apps/web/src/components/CompanionShell.tsx`, `engine/api/routes/voice.py`
  - *Risks:* Disrupting existing assistant layout.
- **V-2: Dedicated Mic + Voice Presence Settings**
  - *Goal:* Add push-to-talk button, mic selection, and privacy settings.
  - *Files:* `CompanionVoiceButton.tsx`, `engine/settings/local_settings.py`
- **V-3: In-App “Hey Zayn” Wake Prototype**
  - *Goal:* Integrate a local wake-word engine (e.g., Porcupine/openWakeWord) while the app is focused.
  - *Risks:* High CPU usage; false positives.
- **V-4: Command Capture After Wake with VAD**
  - *Goal:* Implement silence endpointing and send transcripts over WebSockets.
- **V-5: Short Acknowledgement + Action Event Stream**
  - *Goal:* Wire instant deterministic TTS and progress event chips.
- **V-6: Spoken Results + Follow-Up Listening**
  - *Goal:* Play LLM TTS responses and keep the mic open for 3 seconds after.
- **V-7: Global/Menu-Bar Hey Zayn**
  - *Goal:* Allow wake word to trigger when Zayn is in the background (macOS permission required).
- **V-8: Voice Research Actions**
  - *Goal:* End-to-end voice-driven Obsidian Knowledge Weaving previews.

## 14. Open Questions

- Should Zayn say “Yeah, Salim?” or avoid using the user’s name entirely for a more professional feel?
- Should the wake greeting be strictly casual ("What's up?"), formal, Islamic-coded ("Salam"), or a dynamic mix?
- Should Zayn automatically keep listening after *every* answer, or only when explicitly asking a clarifying question?
- Should Zayn speak full answers by default, or mostly show visual progress and only speak summaries?
- Which specific microphone input will be dedicated to Zayn in a multi-mic setup?
- For local wake word detection, should Zayn use Porcupine, openWakeWord, Apple's native APIs, or a custom rust/Tauri module?