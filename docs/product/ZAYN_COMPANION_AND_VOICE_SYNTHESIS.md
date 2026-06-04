# Zayn Companion + Voice Synthesis

This synthesis combines the Clicky reference study and the Jarvis reference
study into one Zayn-native direction. Both references remain inspiration only.

## Combined Product Direction

Zayn should become a local-first research/study operating system with two
optional assistant surfaces:

- Companion Mode: a small contextual presence near the reading/project workflow.
- Voice-Action Mode: a push-to-talk layer for questions, speech playback, safe
  actions, and project orchestration.

The shared center is Zayn context:

- current document
- selected passage
- active segment
- active project
- source pack
- Project Map
- Project Memory
- context pack
- Obsidian vault destinations
- TTS/read-aloud state
- local activity history

## What Clicky Contributes

Clicky contributes the shape of a lightweight assistant surface:

- floating assistant UX
- cursor-adjacent companion
- screen/context awareness
- lightweight command flow
- overlay guidance
- push-to-talk as a privacy-forward interaction
- clear listening/processing/responding states

Zayn should adapt Clicky's immediacy, not its full-screen capture default.
Zayn's first companion should live inside the main app and use semantic Zayn
context rather than coordinate-based screen interpretation.

## What Jarvis Contributes

Jarvis contributes the voice/action architecture:

- voice-first assistant loop
- WebSocket architecture
- TTS response pipeline
- action registry concept
- memory/search continuity
- AppleScript integration patterns
- Claude Code task spawning patterns
- planning/actions
- long-running task notifications
- visible audio-reactive state

Zayn should adapt Jarvis's orchestration, not its auto-execution posture.
Jarvis shows what is possible; Zayn should turn it into typed proposals,
permission gates, and preview/apply workflows.

## Zayn-Native Synthesis

The synthesis is a two-layer assistant:

1. Companion surface:
   - compact, calm, always optional
   - shows current document/project/source context
   - offers typed or voice input
   - exposes quick actions relevant to the current context
   - can highlight known Zayn UI targets

2. Voice/action protocol:
   - push-to-talk transcript
   - WebSocket event stream
   - assistant text deltas
   - TTS playback chunks or URLs
   - action proposals
   - Obsidian previews
   - memory proposals
   - progress and completion events

Together, this gives Zayn a serious operating-system feel for study: not a
general automation gimmick, but a research instrument that listens when asked,
answers from the right context, and helps turn thoughts into durable notes.

## Safety Model

Zayn's assistant should be safe by design:

- no always-on microphone
- no silent screenshot capture
- no silent Obsidian writes
- no silent Project Memory updates
- no silent Mail/Calendar/Notes reads
- no hardcoded provider keys
- no shell or Claude Code spawning without strong confirmation
- no permission skipping by default
- no copying license-restricted reference code

The user should always know:

- what context Zayn is using
- what Zayn is about to write
- which external app Zayn is reading
- when audio is being captured
- when a provider may receive transcript/audio/text

## Recommended Architecture

Frontend:

- `CompanionMode` evolves into a compact shell.
- Voice controls become part of that shell.
- The assistant drawer remains the deeper conversation/workspace.
- The same selected passage/project state is shared across surfaces.

Backend:

- document questions stay with `engine/api/routes/assistant.py`
- project questions stay with `engine/api/routes/projects.py`
- TTS stays with `engine/api/routes/tts.py`
- Obsidian writes stay with Knowledge Weaving preview/apply
- memory stays proposal-based for projects
- a future `voice` route coordinates streaming events
- a future typed action registry centralizes safety gates

Tauri/macOS:

- start in the main app window
- add floating companion window only after the in-app shell works
- add global shortcuts only after focused controls work
- add external app integrations only with explicit permission UI

## Adopt, Adapt, Avoid

Adopt:

- push-to-talk interaction
- visible assistant states
- TTS response playback through Zayn's TTS
- WebSocket event stream for low-latency state
- action registry concept
- project/day planning as a local Zayn workflow

Adapt:

- audio-reactive orb into a restrained Zayn voice indicator
- screen awareness into internal Zayn context first
- Jarvis memory into Zayn's proposal-based Project Memory
- Claude Code spawning into prompt preparation first
- AppleScript integrations into permissioned read-only summaries first

Avoid:

- continuous listening by default
- raw LLM action tags that execute immediately
- silent memory extraction
- silent external app reads
- direct Apple Notes creation when Obsidian preview/apply fits better
- Claude CLI `--dangerously-skip-permissions`
- copying Jarvis implementation code into Zayn

## Recommended First Phase

The next implementation phase should be a no-permission voice/companion shell:

- compact UI surface
- current context chips
- listen/think/speak/action states
- typed input or mock transcript
- mock action proposal cards
- no microphone yet
- no backend writes
- no external app reads

This validates the feel and context model before introducing audio capture,
WebSockets, TTS, or actions.
