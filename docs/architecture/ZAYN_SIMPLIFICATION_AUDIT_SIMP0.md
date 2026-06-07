# Zayn Simplification Audit (SIMP-0)

## A. Executive Diagnosis
Zayn has reached a level of technical maturity where many powerful subsystems are functional, but the user experience has become cluttered with engineering details. 

**The Core Issue**: Engineering controls and internal diagnostics are visible in the normal user path, creating a "cockpit" effect that overwhelms the calm, assistant-first experience Salim expects. 

**The Solution**: We must separate **Core V1** (the daily research and reading loop) from **Advanced Diagnostics**. Advanced features that are either unstable or require specialized knowledge should be hidden behind disclosure panels or moved to a dedicated Developer/Advanced section.

---

## B. Current Systems Inventory

| Subsystem | Classification | Recommendation |
|-----------|----------------|----------------|
| Home / Ask Zayn | Core V1 | Keep as primary surface. |
| Reader | Core V1 | Keep, refine focus on reading. |
| Projects | Core V1 | Keep, simplify source cards. |
| Notes / Obsidian | Core V1 | Keep, but simplify export settings. |
| Tasks | Core V1 | Keep as local-first daily list. |
| Settings | Core V1 | Needs major simplification (IA). |
| Companion | Core V1 | Stabilize as the voice bridge. |
| Push-to-talk | Core V1 | **Primary Voice Mode**. Must be rock-solid. |
| OpenAI Transcription | Core V1 | Keep as default transcription. |
| Microsoft/Azure TTS | Core V1 | Keep as default voice. |
| Spoken Feedback | Core V1 | Unify settings and fix wiring. |
| Spoken Responses | Merge | Merge into "Spoken Feedback". |
| Conversation Mode | Advanced | Hide tuning parameters (timeouts, etc). |
| Hands-Free Read-Only | Advanced | Hide until Push-to-talk is perfect. |
| Natural Turn-Taking | Advanced | Hide tuning parameters. |
| Follow-up listening | Advanced | Enabled by "Conversation Mode" toggle. |
| Wake Word (openWakeWord) | Requires Setup | Hide internal ONNX status; show simple "Ready/Setup" status. |
| Background Wake | Advanced | Hide from normal path; keep off by default. |
| Start at Login | Advanced | Hide until stability is high. |
| DeepSeek Model Routing | Advanced | Move to "Models" section. |
| Knowledge Weaving | Advanced | Hide from normal view. |
| Apple Calendar/Reminders | Advanced | Hide until setup is initiated by user. |
| Docling / Mistral OCR | Advanced | Hide internal test buttons. |
| Learning Profiles | Advanced | Hide from normal path. |
| Personal Context | Advanced | Hide from normal path. |
| Action Permissions | Core V1 | Simplify to "Basic" vs "Advanced" permissions. |

---

## C. Over-Engineering Diagnosis

### 1. Voice Settings Duplication
Currently, there are multiple overlapping settings for voice: "Spoken Feedback", "Spoken Progress", "Spoken Acknowledgements". 
- **Diagnosis**: A user just wants to know "Does Zayn speak back?". 
- **Fix**: Unify into a single "Spoken Feedback" toggle.

### 2. Technical Jargon in UI
Labels like `melspectrogram.onnx` or `embedding_model.onnx` are visible when "Hey Zayn" setup fails.
- **Diagnosis**: Normal users should never see filename extensions or internal ML model names.
- **Fix**: Use human language: "Zayn needs local hearing models installed."

### 3. Voice Mode Overload
Exposing PTT, Manual Test, openWakeWord, Porcupine, and Global Wake simultaneously.
- **Diagnosis**: The user is forced to understand the differences between providers and modes before they can even speak.
- **Fix**: Default to PTT. Provide a single "Set up Hey Zayn" wizard for anything else.

### 4. Setting Cockpit
Settings like "Follow-up timeout (ms)" or "Max turns per session" are exposed at the top level.
- **Diagnosis**: These are engineering tuning parameters, not user preferences.
- **Fix**: Move to an "Advanced" disclosure.

---

## D. Core V1 Definition (The "Simple Daily Zayn")

The goal is to ensure this loop works 100% of the time without confusion:
1. **Trigger**: Press a button (Talk) or Type a command.
2. **Review**: See the transcript (if voice).
3. **Action**: See one clear result card.
4. **Feedback**: Hear a short audible acknowledgement (if enabled).
5. **Clean State**: Clicks work, CPU is low, no hidden loops.

**Core V1 does NOT include**:
- Background wake word detection.
- Hands-free auto-execution of risky actions.
- Manual tuning of milliseconds for turn-taking.

---

## E. Advanced Diagnostics Definition

Items to move behind "Advanced" or "Developer" sections:
- **Wake Word Internals**: ONNX filenames, calibration scores (moving bars), worker logs.
- **Action History**: The raw JSON/History records.
- **Provider Details**: Specific Azure/OpenAI model names and versions (keep keys in simple view).
- **Automation**: Start-at-login, menu bar background presence.
- **Tuning**: All Millisecond-based timers.

---

## F. Spoken Feedback Truth Model

We will move to a canonical state model for speech to resolve the "Diagnostics work but real commands don't" bug:

1. **Provider Status**: (Backend) Is Azure/TTS configured and reachable?
2. **User Preference**: (Frontend) Is `spoken_feedback_enabled` set to `true`?
3. **Execution Logic**: `if (preference && providerReady) -> SPEAK`.

**The "Browser Playback" Confusion**: 
"Ready if browser playback is allowed" should be replaced with a simple status: 
- `Ready`
- `Blocked by browser` (with a "Play Test Sound" button to unlock).

---

## G. Wake Word Truth Model (Explaner)

**Plain Language explanation for users**:
- **Push-to-talk**: Click to speak. (No special files needed).
- **Hey Zayn**: Listen for phrase. (Requires "Hearing Models").
- **Hearing Models**:
    - **Machinery (Runtime)**: Files that let Zayn process audio locally (`melspectrogram`, `embedding`).
    - **The Phrase**: A file that recognizes your specific wake word (`hey_zayn`).

Zayn will stay in "Setup Required" until these files are detected or uploaded.

---

## H. Recommended Implementation Phases

### SIMP-1: Settings IA Cleanup
- **Goal**: Move advanced fields to collapsed `<details>` or separate sections.
- **Files**: `AppSettingsModal.tsx`.
- **Risk**: Hiding a field that is actually needed for daily use.

### SIMP-2: Canonical Speech Wiring
- **Goal**: Align the `spoken_progress_enabled` setting between UI and Command Controller.
- **Files**: `useZaynCommandController.ts`, `CompanionShell.tsx`, `useVoicePresenceSpeech.ts`.

### SIMP-3: Human-Readable Wake Status
- **Goal**: Replace technical ONNX error messages with "Local hearing setup needed".
- **Files**: `voiceSetupStatus.ts`, `AppSettingsModal.tsx`.

### SIMP-4: Reset & Stabilization
- **Goal**: Ensure the "Reset Voice State" button reliably clears all locks, loops, and processing flags.
- **Files**: `useWakeWordPresence.ts`, `useZaynCommandController.ts`.

---

## I. Risk Assessment
- **Hiding too much**: If a user's API key expires, they need to see the error easily. We must ensure "Advanced" doesn't mean "Hidden Errors".
- **Breaking working paths**: While simplifying, we must not break the (recently fixed) infinite render loops.
- **Safety**: Reducing UI complexity must not reduce the visibility of "Pending Obsidian Write" previews.
