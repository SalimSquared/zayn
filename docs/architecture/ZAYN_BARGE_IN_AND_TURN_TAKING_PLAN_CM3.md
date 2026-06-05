# Zayn Barge-In and Turn-Taking Plan CM-3

## Summary

CM-3 improves in-app conversation turn-taking without enabling uncontrolled
barge-in. Zayn can now pause a session, resume follow-up listening, stop current
speech playback from the UI, and handle local control phrases before action
routing. True voice barge-in remains locked off until echo and feedback handling
are proven safe.

## Why True Barge-In Is Not Fully Enabled Yet

Full barge-in means listening while Zayn is speaking. That creates several
risks:

- The microphone can capture Zayn's own TTS and route it as a user command.
- Echo cancellation behavior differs between browsers, devices, and macOS
  input/output paths.
- Wake and command capture could overlap with TTS playback and create duplicate
  state transitions.
- Safety controls could become ambiguous if "yes" or "do it" is heard while an
  action confirmation is visible.

For now, Zayn must not keep an uncontrolled command microphone open during TTS.

## CM-3 Implementation

CM-3 uses controlled interruption affordances:

- Stop-speaking control in the Companion conversation card.
- Pause/resume/end controls for conversation sessions.
- Local control phrase detection before Ask Zayn routing.
- Delayed follow-up listening after result speech finishes.
- Explicit event stream entries for pause, resume, timeout, stopped speech, and
  control phrase detection.

Control phrases handled locally include:

- End or sleep: `stop`, `go to sleep`, `stop listening`, `that's all`.
- Pause: `wait`, `hold on`, `pause`, `one second`.
- Resume: `continue`, `go on`, `resume`, `keep going`.
- Stop speech: `stop talking`, `stop speaking`, `quiet`, `enough`.
- Cancel turn: `cancel`, `never mind`, `forget that`, `ignore that`.

Leading pause words can be stripped before routing, so "wait, explain the
second part more" becomes a safe reviewed follow-up for "explain the second part
more".

## Future Barge-In Strategies

Possible future approaches:

- Stop-button only, which is the current safe baseline.
- Push-to-interrupt, where the user holds a visible control to stop speech and
  start capture.
- Local VAD during TTS with browser echo cancellation enabled and strict echo
  suppression checks.
- Wake phrase during TTS, where only a local wake provider can interrupt speech.
- Full duplex conversation after explicit calibration and feedback-loop tests.

Any future strategy must preserve:

- Transcript review or the gated CM-2 read-only countdown.
- Confirmation/apply for writes.
- No ambient cloud wake detection.
- No global/background listener in the in-app conversation path.
- No automatic routing of TTS echo as user intent.

## Recommended Next Step

CM-4 should focus on conversation memory and context refinement. True barge-in
should wait for a dedicated architecture and QA pass with echo cancellation,
device routing, and failure-mode tests.
