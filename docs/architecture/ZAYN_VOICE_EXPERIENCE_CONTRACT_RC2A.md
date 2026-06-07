# Zayn Voice Experience Contract RC-2A

## Purpose

Zayn voice must feel like one coherent product flow, not separate diagnostics,
push-to-talk, routing, TTS, wake, and Companion patches. This contract defines
what the user should see and hear for existing local voice features.

## First Launch / First Voice Use

Zayn should show a compact voice readiness area on Home.

Required readiness states:

- Microphone: unknown, granted, denied, or unavailable.
- Push-to-talk transcription: ready or setup required.
- Speech output: ready, off, unavailable, or error.
- Hey Zayn wake: off, setup required with reason, or ready.

Microphone permission is requested only after an explicit user action such as
Set up voice, Test mic permission, or pressing Talk. Zayn must explain that
audio is captured only when the user presses Talk or enables wake listening. No
Calendar, Gmail, browser, filesystem, or unrelated permissions are requested in
this phase.

Push-to-talk readiness requires a configured transcription provider and browser
microphone access. Speech output readiness requires the configured TTS provider
to be available. Hey Zayn readiness additionally requires in-app wake enabled,
a ready provider, an available microphone, and required wake models or
credentials. If a prototype/custom phrase is active, the UI must label it
honestly.

Home and Settings must expose the same voice facts: spoken feedback on/off,
provider readiness, last speech error/status, wake provider, mic permission,
wake model state, wake worker state, selected mic, and setup reason.

## Ask Zayn Push-To-Talk Lifecycle

The visible lifecycle is:

1. idle
2. requesting_mic_permission
3. listening
4. transcript_preview
5. sending
6. routing
7. responding
8. speaking
9. complete
10. error

For every turn:

- Listening shows elapsed time and Cancel.
- Transcribing shows provider/status and Cancel.
- Transcript preview shows editable text and does not route until Send.
- Sending/routing/responding are visible in the command lifecycle card.
- Home and Companion use the same lifecycle language so push-to-talk, wake, and
  typed commands do not feel like separate systems.
- Speaking is visible in the spoken feedback status.
- Complete or error must clear processing locks.
- Reset voice state must stop speech and clear stale visible command state.

## Result Surface Contract

Command results can appear in:

- Home Ask Zayn result surface.
- Companion result card when Companion is open.
- Reader or Project contextual cards when those surfaces own the action.

Results must never be clipped. The result surface must show:

- What the user said.
- What Zayn understood.
- Route/action/status.
- Response text or markdown.
- Error if any.
- Spoken feedback status if relevant.
- Clear or reset affordance.

Hidden or collapsed Companion must not intercept unrelated clicks.

## Spoken Feedback Contract

Zayn speaks short summaries when spoken feedback is on and speech output is
ready. Result rendering must not depend on speech playback. Speech errors are
non-blocking and visible.

Examples:

- Open Reader: "Opening Reader."
- Show tasks: "Showing tasks." or a short equivalent.
- Open settings: "Opening settings."
- Go to sleep: "Going to sleep."
- Hey, how's it going?: "I'm here."
- Read my email: "That integration is not connected yet."
- Save that to Obsidian: "I prepared a preview. I need your confirmation before
  saving."

If spoken feedback is off, the UI says it is off. If speech output is not
ready, the UI says setup is required. If playback fails, the command still
completes and the UI reports a non-blocking speech error.

## Wake Word Contract

"Hey Zayn" means local in-app wake readiness only when the selected wake
provider is truly ready. The app must not imply wake readiness when:

- Wake mode is off.
- Mic permission is missing or unavailable.
- The wake provider is not configured.
- openWakeWord runtime or wake model files are missing.
- Porcupine credentials/model are missing.
- The worker is stopped or errored.

When wake is not ready, Home and Settings show "Hey Zayn setup required" with
the specific reason. If wake is ready for a phrase that is not truly "Hey Zayn",
the UI should say "Wake phrase ready: [label]".

## Latency / Progress Contract

Two or three seconds must not feel broken. The UI should show:

- Listening
- Transcribing
- Heard: "..."
- Routing
- Responding
- Speaking
- Done

No path may leave the UI permanently busy. Duplicate sends are ignored while a
command is actively routing. Failed speech playback cannot block command
completion.

## Safety Contract

Voice is not a permission bypass.

- Transcript preview remains required except the existing gated hands-free
  read-only countdown path.
- Writes still require visible confirmation/apply.
- Obsidian notes use preview/apply.
- Tasks require confirmation.
- Project memory requires proposal/accept or preview/apply.
- Unsupported external requests are future/unavailable and do not access
  external systems.
- "Yes do it" must not silently apply a write without one visible pending
  confirmation.
