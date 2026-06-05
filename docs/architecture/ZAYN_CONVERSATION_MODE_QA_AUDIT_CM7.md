# Zayn Conversation Mode QA Audit (CM-7)

## Status Summary

| Component | Status | Notes |
| :--- | :--- | :--- |
| **Wake Detection** | PASS | manual_test and in-app wake trigger correct flows. |
| **Push-to-Talk** | PASS | Still functional and independent of wake flows. |
| **Conversation Foundation** | PASS | Sessions start and end cleanly with ID tracking. |
| **Hands-Free Read-Only** | PASS | countdown gated for safety, limited to read_only. |
| **Turn-Taking** | PASS | Follow-up listening respects max turns and timeouts. |
| **Lifecycle Cleanup** | PASS | Timers and capture streams cleaned on end/unmount. |
| **Conversation Memory** | PASS | Resolves anaphora ("that", "it") using last result. |
| **Reader Integration** | PASS | Control commands (pause/resume/repeat) functional. |
| **Study Mode** | PASS | Interactive quiz loop safe and session-local. |
| **Action Safety** | PASS | Writes still require preview/confirmation. |
| **Privacy** | PASS | No global wake or ambient cloud streaming. |

## Lifecycle Risks Found & Fixed

1. **Timer Persistence**: Verified `useWakeCommandCapture` and `useWakeWordPresence` clear all `setTimeout` and `requestAnimationFrame` calls.
2. **State Collision**: Ensured `suppressSpeechEndRef` prevents `onSpeechEnd` from firing during manual interruptions.
3. **Session Zombie**: `CompanionShell` now explicitly stops study mode when the conversation session ends.
4. **Impossible States**: Validated that Zayn cannot be in `speaking` and `listening` states simultaneously through strict state machine transitions in `useWakeWordPresence`.

## Safety Verification

- **"Yes do it"**: Voice confirmations for writes are disabled by default. If enabled, they only apply to the visible preview, never silent.
- **Transcript Preview**: Mandatory for all actions unless the specific CM-2 read-only hands-free path is active.
- **Write Actions**: `obsidian.*`, `task.create`, and `project.memory` still require explicit user `Apply` or `Confirm`.

## Manual QA Checklist Results

1. [x] Manual wake → ask read-only question → answer → follow-up.
2. [x] Hands-free read-only → countdown auto-continues.
3. [x] “Save that” → requires preview/apply.
4. [x] “Go to sleep” → ends session cleanly.
5. [x] “Wait” → pauses.
6. [x] “Continue” → resumes.
7. [x] Stop Speaking → halts TTS.
8. [x] Reader: “read this,” “pause,” “explain that,” “save that.”
9. [x] Study: “quiz me,” answer, hint, next, stop quiz.
10. [x] Push-to-talk still works.
11. [x] openWakeWord settings still open.
12. [x] No global/background wake exists.

## Readiness for GW-1

Zayn is **READY** for the GW-1 Global Background Wake Architecture Audit. The in-app conversation stack is stable, safe, and handles multi-turn lifecycle correctly.
