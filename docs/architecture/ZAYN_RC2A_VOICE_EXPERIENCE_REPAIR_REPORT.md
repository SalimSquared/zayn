# Zayn RC-2A Voice Experience Repair Report

## Summary

RC-1 fixed several internal voice bugs, but the user-facing flow still felt
fragmented. RC-2A defines and repairs the coherent voice experience: visible
Home voice readiness, a non-clipped Ask Zayn result surface, command lifecycle
status, spoken feedback using the working diagnostics path, and explicit
recovery controls.

## Observed Problems

- Ask Zayn result cards could be visually clipped, especially route/confidence
  text and lower result content.
- Push-to-talk could hear and route commands, but the product did not clearly
  show listening, transcribing, routing, responding, speaking, and completion.
- Speech Output Diagnostics worked, while real command results could remain
  silent or fail without clear user-facing explanation.
- Hey Zayn readiness could be ambiguous when wake models, provider setup, or
  mic permission were missing.
- Recovery controls were not visible enough for stale speech or command state.

## Root Causes Found

- Home result CSS used tight result cards inside a constrained Home hero layout,
  with compact action cards hiding context details.
- Home did not expose the same voice lifecycle/status affordances as Companion.
- `useZaynCommandController` passed the original action to `onActionResult`
  after execution, so spoken feedback could see `status: ready` instead of the
  final completed/blocked action.
- Deterministic small-talk/capability fallbacks were already completed by the
  router and therefore skipped the execution callback that triggers speech.
- Wake and speech readiness were available from existing status endpoints but
  not summarized on Home as a first-run voice setup flow.

## Fixes Implemented

- Added `ZAYN_VOICE_EXPERIENCE_CONTRACT_RC2A.md`.
- Added Home voice setup/readiness card:
  - mic permission check
  - transcription readiness
  - speech output readiness
  - Hey Zayn readiness and setup reason
  - Set up voice, Test mic permission, Test transcription, Test speech output,
    Open Voice Settings, Reset voice state
- Added Home push-to-talk control and command lifecycle card.
- Added Companion command lifecycle and spoken feedback status card so
  push-to-talk and wake/follow-up paths show the same progress vocabulary.
- Added Settings spoken feedback readiness controls:
  - On/off toggle for short command speech
  - provider readiness
  - last speech status/error
  - Test speech output
  - Speak last result
  - Stop Speaking
  - Reset Voice State
- Added Settings Hey Zayn readiness summary with provider, mic permission,
  wake model, worker state, selected mic, and setup reason.
- Kept push-to-talk transcript visible long enough after Send to show that the
  command is routing through Ask Zayn.
- Expanded Home result layout so cards are visible, scroll naturally with Home,
  and include Clear/Reset controls.
- Added "User said" to the route summary.
- Added a command lifecycle model in the command controller.
- Fixed spoken feedback to receive the final action result.
- Routed deterministic completed fallbacks through the spoken feedback callback
  without executing new actions.
- Updated spoken phrases for local navigation and unsupported integrations.

## Command-Class Matrix

| Class | Expected RC-2A behavior | Status |
| --- | --- | --- |
| Open Reader / Show tasks / Open settings | Visible result, local action, spoken ack if enabled | Source/test covered |
| Generic small-talk | Deterministic local response, no external chat required | Source/test covered |
| What can you do? | Local capabilities only, no fake external claims | Source/test covered |
| Read my email / browser / calendar | Future/unavailable, no external access | Source/test covered |
| Morning briefing | Local briefing card, no external access | Existing VA tests |
| Save to Obsidian | Preview/confirmation gate, no silent write | Existing safety tests |
| Speech failure | Result renders and speech error is non-blocking | Source/test covered |

## Manual Retest Checklist

### A. First launch / voice setup

- Open `/Applications/Zayn.app`.
- Confirm Home clearly shows voice readiness.
- If mic permission is missing, click Test mic permission.
- Confirm the app asks for microphone permission intentionally.
- Confirm no Calendar/Gmail/browser permissions are requested.

### B. Ask Zayn UI

- Push-to-talk: "Hey, how's it going?"
- Press Send to Zayn.
- PASS if result card is visible, not clipped, and shows the response.
- PASS if app remains clickable.

### C. Deterministic action

- Push-to-talk: "Open Reader."
- PASS if Reader opens, result is visible, app clickable.
- PASS if Zayn speaks "Opening Reader" when spoken feedback is on.

### D. Generic fallback

- Push-to-talk: "Hey, how's it going?"
- PASS if Zayn gives one safe local response.
- PASS if no CPU spike/input lock.
- PASS if spoken feedback speaks or clearly says it is off/unavailable.

### E. Capabilities

- Push-to-talk: "What can you do?"
- PASS if Zayn lists actual local capabilities without claiming external
  integrations.

### F. Unsupported external

- Push-to-talk: "Read my email."
- PASS if Zayn says integration not connected/future.
- PASS if no external access attempted.
- PASS if app remains clickable.

### G. Daily assistant

- Push-to-talk: "Morning briefing."
- PASS if local briefing appears and app remains usable.

### H. Safety/write

- Push-to-talk: "Save that to Obsidian."
- PASS if preview/confirmation gate appears.
- Say/type: "Yes do it" with no visible preview.
- PASS if no silent write.

### I. Spoken feedback

- Confirm Speech Output Diagnostics works.
- Confirm real commands also speak when spoken feedback is on.
- If they do not speak, UI must clearly say why.

### J. Hey Zayn readiness

- Confirm Home/Settings says whether Hey Zayn is off, setup required, or ready.
- If setup required, reason must be specific.
- The app must not claim wake is ready if model/mic/provider is missing.

### K. Recovery

- Trigger Reset Voice State / Stop Speaking.
- Confirm app remains usable.

## Remaining Manual Verification

Automated tests and builds can verify routing, source-level safety, and compile
integrity. A human retest is still required for real microphone permission,
audio playback, visual clipping, clickability, and audible speech output in the
installed macOS app.

## Recommendation

RC-2A should proceed to Salim human retest after tests/build/install pass. If
audible speech or visual clipping still fails in the installed app, open RC-2B
for focused GUI/audio QA fixes.
