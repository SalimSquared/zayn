# Clicky Reference Architecture

This document studies the public MIT-licensed Clicky repository cloned into
`_reference/clicky`. It treats Clicky as an inspiration system only, not as code
to copy into Zayn.

## Product Summary

Clicky is a macOS menu bar AI companion that lives near the cursor. The core
interaction is push-to-talk: the user holds `ctrl + option`, speaks, Clicky
captures the current screen, sends the transcript and screenshots to Claude,
speaks the answer with ElevenLabs, and can animate a blue pointer toward a UI
element mentioned in the answer.

At the product level, Clicky is optimized for:

- Fast ambient help from anywhere on macOS.
- Voice-first questions instead of opening a large chat surface.
- Screen-aware answers that can reference visible UI.
- Animated pointing, so the assistant can show where to click.
- A lightweight companion identity: menu bar control panel plus cursor buddy.

That is close to the feeling Zayn should borrow, but Clicky is a whole-system
screen assistant. Zayn should translate the idea into a reader/project/research
companion whose strongest context is internal Zayn state.

## Repository Shape

Clicky has two main parts:

- `leanring-buddy/`: native macOS app written in SwiftUI with AppKit bridges.
- `worker/`: Cloudflare Worker proxy for external API calls.

The most important files are:

- `leanring-buddy/leanring_buddyApp.swift`: app entry point and menu bar setup.
- `leanring-buddy/CompanionManager.swift`: central voice/context/TTS/overlay state machine.
- `leanring-buddy/MenuBarPanelManager.swift`: menu bar `NSStatusItem` and custom dropdown panel.
- `leanring-buddy/CompanionPanelView.swift`: SwiftUI control panel.
- `leanring-buddy/OverlayWindow.swift`: transparent always-on-top cursor overlay.
- `leanring-buddy/CompanionScreenCaptureUtility.swift`: ScreenCaptureKit screenshot capture.
- `leanring-buddy/BuddyDictationManager.swift`: push-to-talk mic recording.
- `leanring-buddy/GlobalPushToTalkShortcutMonitor.swift`: global hotkey event tap.
- `leanring-buddy/BuddyTranscriptionProvider.swift`: pluggable transcription provider protocol.
- `leanring-buddy/AssemblyAIStreamingTranscriptionProvider.swift`: AssemblyAI realtime STT.
- `leanring-buddy/OpenAIAudioTranscriptionProvider.swift`: upload-based transcription fallback.
- `leanring-buddy/AppleSpeechTranscriptionProvider.swift`: Apple Speech fallback.
- `leanring-buddy/ClaudeAPI.swift`: Claude vision streaming client.
- `leanring-buddy/ElevenLabsTTSClient.swift`: TTS request and playback.
- `worker/src/index.ts`: proxy routes for Claude, ElevenLabs, and AssemblyAI tokens.

## Main App Architecture

Clicky is a native menu bar-only macOS app. `Info.plist` sets `LSUIElement` to
true, so it has no Dock icon and no normal main window. A menu bar icon opens a
custom floating panel, while the companion cursor is rendered in transparent
overlay windows.

The app follows a central coordinator pattern:

- `CompanionManager` owns the interaction state.
- It publishes voice state: `idle`, `listening`, `processing`, `responding`.
- It owns dictation, shortcut monitoring, screen capture, Claude requests, TTS,
  overlay visibility, onboarding, and conversation history.
- The panel and overlay observe the manager through SwiftUI state.

This is effective for a small native companion because one interaction crosses
many subsystems. It would be too monolithic for Zayn if copied directly. Zayn
should split the same responsibilities across a small frontend companion state
store, Tauri window/plugin commands, and FastAPI services.

## UI Structure

Clicky's UI has two surfaces.

The menu bar panel:

- Created by `MenuBarPanelManager` as a custom borderless `NSPanel`.
- Hosted with `NSHostingView` and rendered by `CompanionPanelView`.
- Non-activating, floating, transparent, and dismissed by click-outside monitor.
- Shows status, permissions, model choice, onboarding, and basic app controls.

The cursor overlay:

- Created by `OverlayWindowManager` as one transparent `NSWindow` per screen.
- `OverlayWindow` is borderless, click-through, joins all Spaces, and sits at
  a very high window level.
- `BlueCursorView` follows the cursor, displays listening/processing/responding
  states, shows small bubbles, and animates target pointing.

The design lesson for Zayn is not the blue cursor itself. The useful pattern is
"small persistent companion plus rich contextual response surface" rather than
"giant chat drawer as the only assistant."

## Floating Companion And Overlay

Clicky's overlay is native AppKit, not web UI. It uses transparent windows that:

- Cover each connected screen.
- Ignore mouse events so the user can click through them.
- Stay visible above other app windows.
- Track cursor position with a timer and local screen coordinate conversion.
- Animate a triangle pointer along a bezier path to a target coordinate.

Claude is instructed to append tags such as `[POINT:x,y:label]` or
`[POINT:x,y:label:screen2]`. Clicky strips that tag from the spoken text, maps
the screenshot pixel coordinate back into AppKit display coordinates, and sets
`detectedElementScreenLocation` for the overlay to animate.

Reusable idea:

- A compact assistant can visually guide the user instead of only answering in
  text.

Not directly reusable:

- Always-on system-level screen overlays are too broad for Zayn's first version.
- A pointer based on arbitrary external screenshots conflicts with Zayn's
  privacy-first direction unless explicitly enabled and clearly visible.

## Push-To-Talk

Clicky uses a global listen-only `CGEvent` tap in
`GlobalPushToTalkShortcutMonitor`. The default shortcut is `ctrl + option`.

The shortcut monitor publishes press/release transitions:

- Press starts a keyboard dictation session.
- Release asks the transcription provider to finalize.
- The overlay shows waveform/listening state while recording.
- The final transcript is sent to the companion manager.

`BuddyDictationManager` handles the push-to-talk pipeline:

- Requests/checks microphone and speech permissions.
- Starts `AVAudioEngine`.
- Streams audio buffers into the active transcription provider.
- Tracks audio power for waveform UI.
- Produces a final transcript on key release.

Reusable idea:

- Push-to-talk is a strong privacy UX because the user knows exactly when the
  microphone is active.

Zayn adaptation:

- Start with an in-Zayn push-to-talk button or scoped keyboard shortcut.
- Avoid global shortcut/listen-only event tap until the companion shell proves
  useful and permission prompts are designed.

## Screen Context

Clicky captures all connected screens with ScreenCaptureKit each time the user
speaks. `CompanionScreenCaptureUtility.captureAllScreensAsJPEG()`:

- Calls `SCShareableContent.excludingDesktopWindows`.
- Excludes Clicky's own windows.
- Finds which display contains the cursor.
- Sorts that display first as "primary focus".
- Resizes each screenshot to a maximum dimension of 1280.
- Encodes JPEG at 0.8 quality.
- Labels images with screen number, cursor focus, and image dimensions.

Clicky sends the screenshots with the voice transcript to Claude. The prompt
asks Claude to reference screen details only when relevant and to return a
pointing tag when pointing helps.

This is powerful, but it is also the biggest mismatch with Zayn. Zayn should
prefer internal context first:

- Selected PDF passage.
- Active segment and surrounding segments.
- Active document metadata.
- Active project, Project Map, context pack, source notes, and Working Memory.
- Current conversation and saved Obsidian context.

External screenshot capture should be a later optional mode, never silent, and
ideally limited to the Zayn window unless the user deliberately grants broader
screen context.

## Microphone, Audio, And Transcription

Clicky has a clean transcription provider abstraction:

- `BuddyTranscriptionProvider` defines provider capability and session startup.
- `BuddyStreamingTranscriptionSession` accepts audio buffers and finalization.
- `AssemblyAIStreamingTranscriptionProvider` is the primary provider.
- `OpenAIAudioTranscriptionProvider` is an upload fallback.
- `AppleSpeechTranscriptionProvider` is the local Apple Speech fallback.

AssemblyAI is used via websocket with short-lived tokens fetched through the
Cloudflare Worker. OpenAI uploads buffered WAV audio. Apple Speech uses the
system speech framework. Audio conversion helpers convert microphone buffers to
provider-friendly PCM/WAV.

Useful Zayn idea:

- Keep speech-to-text behind a provider interface.
- Make the first UI agnostic to the transcription backend.
- Allow a local or Apple-native provider later for stronger privacy.

Zayn conflict:

- Streaming all speech to AssemblyAI by default is not local-first.
- Provider choice and retention must be visible in Zayn settings.

## TTS

Clicky sends text to ElevenLabs through `/tts` on its Worker and plays the
returned MP3 with `AVAudioPlayer`. TTS is part of the main voice loop: after
Claude returns an answer, Clicky speaks the stripped response text, then hides
the transient overlay after playback and pointing finish.

Zayn already has TTS infrastructure:

- `engine/api/routes/tts.py` supports segment TTS and assistant-message TTS.
- Audio is cached under Zayn data paths and served back through `/audio/...`.
- The frontend can generate and play assistant message audio.

Zayn should extend the existing TTS service rather than add a direct ElevenLabs
client to the companion. The companion can request speech for selected text,
current paragraph, or an assistant answer using the same provider abstraction
and cache rules as the rest of the app.

## External APIs And Proxy Backend

Clicky's Cloudflare Worker has three routes:

- `POST /chat`: forwards to Anthropic Messages API.
- `POST /tts`: forwards to ElevenLabs TTS.
- `POST /transcribe-token`: gets a short-lived AssemblyAI websocket token.

The Worker keeps API keys out of the app binary. That is good for a distributed
public app, but it centralizes user data through a remote proxy. Zayn is already
a local desktop app with a local FastAPI backend and local settings. For Zayn,
the equivalent should be:

- Store user-provided provider credentials in local settings/keychain where
  possible.
- Route all assistant/STT/TTS requests through `engine/` so behavior is auditable.
- Do not add a mandatory third-party proxy service.
- Keep provider status visible in settings.

## macOS Permissions

Clicky needs:

- Microphone: for push-to-talk recording.
- Accessibility: for the global keyboard event tap.
- Screen Recording: for screenshot capture.
- Screen Content/ScreenCaptureKit picker access: for ScreenCaptureKit capture.
- Speech Recognition: when using Apple Speech fallback.

Its `Info.plist` includes usage strings for microphone, screen capture, and
speech recognition, and its app logic polls permission state for UI feedback.

Zayn should need fewer permissions at first:

- Phase 1 shell: no new macOS permissions.
- Push-to-talk inside the app: microphone only.
- Global hotkey: accessibility or a Tauri/global-shortcut plugin permission.
- Zayn-window context: preferably no broad screen recording; use internal React
  state and document selection.
- Optional external screen-aware mode: explicit screen recording permission with
  an always-visible indicator.

## Reusable Ideas

- Companion as a small, fast surface separate from the full chat drawer.
- Push-to-talk as an explicit, trust-preserving interaction.
- A visible state machine: idle, listening, thinking, speaking.
- Provider abstraction for transcription.
- TTS as a natural response mode, especially for reading/study.
- Conversation memory scoped to a session.
- Visual guidance/spotlight tags separate from spoken response text.
- Transient mode that appears only during an interaction.
- Permission status surfaced in the UI before features fail.

## Not Suitable For Zayn

- Copying a native SwiftUI/AppKit architecture into a Tauri/React/FastAPI app.
- Always capturing all screens as the default context source.
- Making a remote Cloudflare Worker mandatory.
- Sending screenshots, voice, and chat through multiple cloud vendors by default.
- A playful cursor identity if it undermines Zayn's serious research tone.
- Analytics collection like PostHog without a separate explicit product decision.
- Onboarding videos/music and broad external-app teaching flows.

## Local-First And Privacy Conflicts

Clicky's strongest product move is also its biggest privacy concern: every
spoken interaction can combine voice transcript, screenshots of all displays,
and cloud model calls. That is acceptable for a general screen assistant only
with very explicit consent, but it conflicts with Zayn's local-first posture.

For Zayn:

- The microphone must never be always-on.
- Screen capture must never be silent.
- Zayn should not capture unrelated apps by default.
- User-selected text and Zayn-owned document/project context should be the
  default evidence.
- Obsidian writes must remain preview-first and apply-only.
- Provider choices should be visible and optional, with deterministic fallback
  behavior where possible.

## Zayn-Native Opportunities

Clicky can inspire these Zayn-native features:

- Companion Mode: small floating Zayn surface for current reading/project work.
- Voice command mode: explicit push-to-talk inside Zayn first.
- Document-aware quick questions based on selected PDF passage.
- Project-aware quick questions using Project Map, context pack, sources, and
  Working Memory.
- Read selected text aloud using existing TTS routes.
- "Explain this paragraph" from selected reader context.
- "Save this to Obsidian" through Knowledge Weaving preview/apply.
- Source-local note and universal knowledge note shortcuts.
- UI spotlight/highlight within Zayn's own React interface.
- Optional, later screen-aware mode with visible capture indicator and narrow
  user consent.
