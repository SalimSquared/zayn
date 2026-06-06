# Zayn Global Wake Privacy & Abuse QA Audit (GW-6)

## Executive Summary
This audit evaluates the safety, privacy, and reliability of Zayn's global background wake system implemented in phases GW-1 through GW-5. The system is designed to provide a "Jarvis-style" summoning experience while strictly adhering to local-first, anti-surveillance mandates.

## Privacy Surface Audit

| Aspect | Status | Findings |
| :--- | :--- | :--- |
| **Raw Audio Storage** | PASS | `store_audio` setting defaults to OFF. Audio is processed in memory or transient files for transcription only. |
| **Ambient Recording** | PASS | No ambient audio is sent to the cloud. Background wake detection is 100% local (openWakeWord). |
| **Command Buffering** | PASS | No command audio is recorded or buffered while the app is hidden. Capture starts only after focus and greeting. |
| **Secrets & Keys** | PASS | No hardcoded secrets. `local_settings.json` is gitignored. UI receives masked configuration only. |
| **Transcript Logging** | PASS | Sensitive data (API keys, tokens) is redacted from logs and action history using regex sanitization. |

## Abuse Scenario Audit

| Scenario | Result | Mitigation |
| :--- | :--- | :--- |
| **Forgetting Background Wake** | PASS | macOS yellow dot indicator + "Active" status in Companion and Settings. |
| **False Wake (Conversation)** | PASS | Zayn focuses and greets. Easily dismissed via "Stop", "Sleep", or "Never mind". |
| **Wake while Zayn Speaking** | PASS | Ignored via "Busy State" check (`zayn_speaking`). |
| **Wake while Preview Open** | PASS | Ignored via "Busy State" check (`transcript_preview_open`). |
| **Wake while Confirming Write** | PASS | Ignored via "Busy State" check (`conversation_active`). |
| **"Save that" Follow-up** | PASS | Triggers `obsidian.create_note_preview` (Preview/Apply flow), never silent write. |
| **"Yes, do it" (Dangerous)** | PASS | Confirmation only applies to the *visible* preview. No silent dangerous actions. |
| **Mic Denied / Model Missing** | PASS | System reports "Mic Unavailable" or "Model Missing". Does not pretend to listen. |
| **Duplicate Wake Spam** | PASS | 3000ms `DETECTION_COOLDOWN_MS` suppresses rapid-fire triggers. |

## Command Safety Audit

- **Hands-Free Mode**: Strictly limited to `read_only` actions. `obsidian.*`, `task.*`, and `settings.*` are explicitly excluded from auto-execution.
- **Writes/Mutations**: `MUTATION_SAFETY` ensures `obsidian_preview_apply`, `internal_write_requires_confirmation`, and `audio_generation_requires_confirmation` always require explicit user interaction or "Ready" confirmation.
- **Obsidian**: All note-taking starts with a visible preview in the Notes surface. Zayn never writes to the vault without an explicit "Apply" click.
- **Tasks**: Creating or completing tasks requires a confirmation dialog and explicitly notes that no external writes occur.

## Background Wake State Audit

- **Off**: No polling or detection handling occurs.
- **Paused**: Wake events are detected by the backend but ignored by the frontend bridge (`WakeIgnoredReason: wake_paused`).
- **Setup Required**: System honors missing hardware or assets. "Active" status is only shown when the local worker is ready and the mic is accessible.
- **Diagnostics**: Safely exposes metadata (counts, timestamps, reasons) without leaking user content or model internals.

## UI Honesty Audit

- Labels in Settings and Companion correctly reflect the current state (**Active**, **Paused**, **Setup Required**).
- Privacy hints explicitly state: "Wake detection stays local. Zayn does not record your command until the app is visible."
- No "Always Listening" overpromises when permissions are denied.

## Fixes Made (GW-6)
- Verified and enforced safety locks for `no_command_buffering` and `start_at_login` in `local_settings.py`.
- Hardened `useWakeWordPresence` to log detailed `WakeIgnoredReason` for diagnostics.
- Refined focus recovery and polling lifecycle for multi-day reliability.

## Remaining Risks
- **macOS App Nap**: Extremely aggressive power saving could delay background polling. Recommendation: Add native background priority entitlement in GW-7.
- **False Positives**: Local models may occasionally misfire. Mitigation: "Sleep" and "Pause" controls are easily accessible from the menu bar.

## Recommendation
Zayn is **READY** for Phase GW-7 (Start-at-Login and Background Presence Planning). The current conversation and wake stack is robust, safe, and privacy-preserving.
