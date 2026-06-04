# Jarvis Reference Architecture

This document studies `https://github.com/ethanplusai/jarvis`, cloned locally at
`_reference/jarvis`, as a reference system only. Jarvis is useful inspiration for
Zayn's future voice and action layer, but its code is license-restricted for
personal non-commercial use and should not be copied into distributable Zayn
code without separate licensing.

## 1. Product-Level Summary

Jarvis is a voice-first macOS assistant. The user speaks to a browser-based orb,
Jarvis transcribes the utterance, routes it through a FastAPI backend, generates
a short Claude response, speaks the answer through Fish Audio TTS, and can
trigger real local actions such as opening Terminal, browsing, checking Apple
Calendar/Mail/Notes, creating tasks, storing memories, or spawning Claude Code.

The user experience is powerful because it compresses several workflows into a
single natural-language loop:

- ambient voice conversation
- audio-reactive visual state
- fast local intent detection
- LLM response generation
- TTS playback
- background task dispatch and completion notifications
- AppleScript access to local macOS apps
- Claude Code subprocess orchestration

For Zayn, the relevant idea is not the JARVIS persona or the exact orb. The
important lesson is a voice/action orchestration layer that can sit above local
context, long-running work, memory, and external integrations. Zayn should adapt
this into a local-first research/study assistant grounded in the active document,
project, source pack, Project Map, Project Memory, TTS/read-aloud, and Obsidian
preview/apply flows.

What is less relevant to Zayn:

- the Tony Stark/JARVIS fan-project identity
- continuous browser speech recognition as the default
- auto-executing broad system actions from model-produced text tags
- writing `CLAUDE.md` into arbitrary Desktop folders
- default Claude CLI `--dangerously-skip-permissions`
- broad screenshot/screen access without a Zayn-specific permission model

## 2. Technical Architecture

### Repository Shape

Jarvis is a compact Python/TypeScript/macOS reference app:

- `server.py`: main FastAPI app, WebSocket voice handler, LLM calls, action
  routing, Claude Code task orchestration, settings APIs, and TTS.
- `frontend/src/main.ts`: browser state machine for idle/listening/thinking/speaking.
- `frontend/src/voice.ts`: Web Speech API recognition and AudioContext playback.
- `frontend/src/ws.ts`: reconnecting WebSocket client.
- `frontend/src/orb.ts`: Three.js particle orb driven by state and audio analyser.
- `memory.py`: SQLite memories, notes, tasks, and FTS5 search.
- `calendar_access.py`: Apple Calendar reads through AppleScript.
- `mail_access.py`: Apple Mail read-only integration through AppleScript.
- `notes_access.py`: Apple Notes read/create integration through AppleScript.
- `actions.py`: Terminal, browser, Claude Code, and AppleScript action helpers.
- `browser.py`: visible Playwright Chromium browsing and research.
- `work_mode.py`: persistent `claude -p` sessions per project.
- `dispatch_registry.py`: SQLite registry for active/recent Claude dispatches.
- `qa.py`: optional Claude CLI verification and retry loop.
- `screen.py`: active-window enumeration and screenshot plus Claude vision.
- `desktop-overlay/JarvisOverlay.swift`: optional transparent macOS overlay.

### Backend Structure

The backend is intentionally centralized. `server.py` owns configuration,
lifecycle, Anthropic client creation, Fish Audio TTS, WebSocket handling, REST
settings endpoints, fast intent detection, action-tag extraction, and dispatch
execution. That makes the prototype easy to understand, but it creates a large
blast radius. A Zayn-native version should split the same responsibilities into:

- `engine/api/routes/voice.py` or `engine/api/routes/companion.py`
- `engine/voice/` for transcription and event-loop orchestration
- `engine/actions/` for typed actions and safety gates
- existing `engine/tts/` for speech output
- existing `engine/projects/` and `engine/assistant/` for grounded answers
- existing `engine/knowledge_weaving/` for Obsidian preview/apply

### Frontend Structure

The frontend is a Vite + TypeScript single page with:

- a full-page orb canvas
- a small status text
- mute/menu/settings controls
- continuous Web Speech API recognition
- WebSocket messages to `/ws/voice`
- AudioContext queue playback for base64 MP3 responses

The UI state machine is simple and valuable:

- `idle`
- `listening`
- `thinking`
- `speaking`

Zayn should reuse this kind of visible state model, but inside Zayn's existing
React app and with push-to-talk as the default.

### WebSocket Communication

Jarvis uses `/ws/voice`. The frontend sends final transcript messages:

```json
{"type":"transcript","text":"...","isFinal":true}
```

The backend sends messages such as:

```json
{"type":"status","state":"thinking"}
{"type":"audio","data":"<base64 mp3>","text":"spoken text"}
{"type":"text","text":"fallback text"}
{"type":"task_spawned","task_id":"...","prompt":"..."}
{"type":"task_complete","task_id":"...","status":"...","summary":"..."}
```

This is effective for a prototype, but Zayn should use more explicit event
types with typed payloads, request IDs, scope IDs, and action safety metadata.

### Voice Loop

The core Jarvis loop is:

1. Browser starts continuous Web Speech API recognition.
2. Browser sends final transcript over WebSocket.
3. Backend marks status as thinking.
4. Backend checks work mode, fast keyword actions, or LLM chat.
5. LLM response may contain an action tag.
6. Backend strips and dispatches the action.
7. Backend generates TTS via Fish Audio.
8. Backend sends base64 audio over WebSocket.
9. Browser decodes audio into an AudioBuffer queue.
10. Orb reacts to `speaking` state and AudioContext analyser data.

This is relevant to Zayn, but Zayn should change the front of the loop:

- no always-on listening
- push-to-talk or explicit wake button
- transcript preview or clear visible transcript
- current document/project/source context snapshot sent with the request
- assistant response stream separated from TTS stream

### TTS Pipeline

Jarvis uses Fish Audio:

- `FISH_API_KEY` from `.env`
- optional `FISH_VOICE_ID`
- backend POST to Fish Audio TTS
- MP3 bytes base64-encoded in WebSocket JSON
- frontend decodes and plays through AudioContext

Zayn already has `engine/tts/` and `engine/api/routes/tts.py`, including local
audio caching for read-aloud and assistant-message TTS. Zayn should extend that
provider abstraction rather than add a separate Fish-only pathway.

### LLM Provider Usage

Jarvis uses Anthropic:

- fast responses with Haiku-class models
- deeper research/planning with Opus-class models
- Claude vision for screenshots
- Claude CLI for code execution and QA

The keys are read from `.env` or settings. Zayn should keep model/provider
configuration in local settings/environment and never hardcode keys.

### Memory System

Jarvis stores memory in `data/jarvis.db` using SQLite and FTS5:

- `memories`: facts, preferences, projects, people, decisions
- `tasks`: title, priority, status, due date, project, tags
- `notes`: freeform content with topic and tags
- FTS virtual tables for search

Memory is injected into prompts through `build_memory_context`. Jarvis can also
extract memories from conversations in the background and store them directly.

This is powerful but too silent for Zayn. Zayn's project memory already uses
proposal/review/accept flows and mirrors accepted memory into Obsidian Working
Memory. Zayn should keep that confirmation pattern.

### Action System

Jarvis has two layers:

- fast keyword intent detection for obvious commands
- LLM-embedded action tags such as `[ACTION:BUILD]`, `[ACTION:BROWSE]`,
  `[ACTION:RESEARCH]`, `[ACTION:PROMPT_PROJECT]`, `[ACTION:ADD_TASK]`,
  `[ACTION:REMEMBER]`, `[ACTION:CREATE_NOTE]`, and `[ACTION:SCREEN]`

The backend strips tags and executes side effects. Some actions run immediately
in background tasks. This makes the demo feel capable, but it also couples model
text too tightly to execution. Zayn should use typed action proposals with
confirmation gates rather than raw text tags.

### Browser Automation

`browser.py` uses Playwright and launches visible Chromium. It can search
DuckDuckGo, visit pages, extract main text, screenshot pages, and assemble a
research result. This is useful as a mental model for "visible automation the
user can watch," but Zayn should postpone browser automation. Zayn's first
research workflows should stay inside documents, projects, and Obsidian.

### AppleScript Integrations

Jarvis uses AppleScript heavily:

- Calendar: reads calendar names and today's events.
- Mail: launches Mail if needed and reads accounts, unread counts, recent
  messages, search results, and selected message content.
- Notes: reads recent notes, searches notes, reads by title, creates new notes.
- Terminal: opens Terminal, runs commands, launches Claude Code, types into
  existing sessions.
- Chrome/Firefox: opens URLs.
- System Events: reads active windows and types into Terminal.

These integrations are attractive because they avoid OAuth and use local app
state. They also require macOS automation permissions and can expose very
private data. Zayn should make all external-app reads permissioned, visible, and
off by default.

### Claude Code Integration

Jarvis integrates Claude Code in several ways:

- opens Terminal and runs `claude`
- launches `claude -p --output-format text`
- optionally adds `--dangerously-skip-permissions`
- writes prompts or `CLAUDE.md` files into project directories
- tracks dispatches in SQLite
- summarizes subprocess output through Haiku
- optionally runs QA and retries with another Claude CLI call
- maintains a work-mode session that uses `--continue`

For Zayn, this is the highest-risk and most interesting feature. The useful
adaptation is "prepare a strong Claude Code prompt from Zayn project context."
Actually spawning Claude Code should be a later, explicit, strongly confirmed
phase.

### Desktop Overlay And macOS Components

Jarvis includes a Swift `JarvisOverlay` app that creates a transparent
click-through desktop-level window with a WebKit-rendered orb synced to the
backend WebSocket. It is visually interesting, but not a first Zayn step. Zayn
should begin with an in-app voice/companion surface, then consider an optional
Tauri companion window after the core loop is safe.

### Data Storage

Jarvis stores local runtime data under the repo:

- `data/jarvis.db`
- dispatch registry in the same DB
- active work session JSON
- generated research reports under Desktop/project folders
- `.env` for API keys/settings

Zayn should keep runtime data in `~/Library/Application Support/com.zayn/data`
and keep Obsidian writes preview/apply.

### Environment Variables And API Keys

Jarvis expects:

- `ANTHROPIC_API_KEY`
- `FISH_API_KEY`
- optional `FISH_VOICE_ID`
- optional `USER_NAME`
- optional `CALENDAR_ACCOUNTS`
- optional `JARVIS_SKIP_PERMISSIONS`
- optional weather location settings

The `.env.example` says `JARVIS_SKIP_PERMISSIONS` defaults to true because voice
execution cannot answer interactive CLI prompts. That is a major safety mismatch
with Zayn. Zayn should default to not spawning shell/Claude Code actions at all.

### Security And Privacy Risks

Key risks found:

- continuous microphone listening by default
- model-produced action tags can trigger side effects
- silent memory extraction and storage
- optional screenshot capture and vision analysis
- AppleScript reads Mail/Calendar/Notes from local apps
- Terminal automation can type commands
- Claude CLI can run with skipped permissions
- project prompts and `CLAUDE.md` files are written into Desktop folders
- generated reports and local DBs may accumulate private data
- license restricts commercial use and derivative works

## 3. Voice Architecture

Speech input is handled in the browser through `SpeechRecognition` or
`webkitSpeechRecognition`, with `continuous = true` and `interimResults = true`.
Jarvis only sends final transcripts to the server. Interim results are not used
as backend events.

The frontend sends the transcript to `/ws/voice` with `type: transcript`. The
backend ignores non-final transcript messages and processes final user text.

Intent routing happens in this order:

1. If work mode is active, decide whether the utterance is casual chat or should
   go to `claude -p`.
2. If not in work mode, run fast keyword detection for obvious local actions.
3. If no fast action matches, call Anthropic for a short response.
4. Parse any embedded action tag from the response.
5. Dispatch the action asynchronously when applicable.

Responses are generated by Anthropic using a large system prompt that includes
personality, capabilities, context, tasks, memories, calendar/mail summaries,
and active dispatch state. The response is intentionally short for TTS.

TTS is generated server-side by Fish Audio. The backend strips markdown for
speech, calls the provider, base64-encodes the audio, and sends it to the
frontend as an `audio` message. The frontend decodes base64 into an AudioBuffer,
queues it, and plays it through an AudioContext analyser. The orb reads analyser
frequency data to change particle motion while speaking.

## 4. Action Architecture

Jarvis decides chat versus act through:

- fast deterministic keyword detection for common commands
- LLM action tags in the generated response
- work-mode state, which redirects non-casual utterances into Claude Code

Action tags are plain text suffixes in the assistant response. The backend
extracts the tag, removes it from spoken text, and dispatches based on the tag
name and target payload. Examples:

- `[ACTION:BROWSE] query or URL`
- `[ACTION:BUILD] detailed task`
- `[ACTION:PROMPT_PROJECT] project ||| prompt`
- `[ACTION:ADD_TASK] priority ||| title ||| description ||| due_date`
- `[ACTION:REMEMBER] content`

Tasks and reminders are represented inside Jarvis's SQLite `tasks` table rather
than Apple Reminders. Plans are conversational: the system prompt tells the
assistant to combine calendar context and tasks, ask for priorities, create
tasks, and save plans as notes.

Claude Code sessions are spawned through Terminal AppleScript or subprocesses:

- create/select working directory
- write a prompt or `CLAUDE.md`
- run `claude` or `claude -p`
- track dispatch state
- summarize output after completion
- optionally run QA and retry

Safety controls exist in pockets:

- Mail is read-only by design.
- Notes are read/create only, not edit/delete.
- Some actions are visible because Terminal or Chromium opens.
- There are timeouts around subprocesses and AppleScript.

Missing or weak controls:

- no universal confirmation gate before side effects
- no preview/apply for memory writes
- no preview/apply for Apple Notes creation
- action tags from model text can trigger execution
- dangerous Claude CLI permission skipping is enabled by default
- no per-integration permission dashboard robust enough for Zayn

## 5. Memory Architecture

Jarvis memory stores:

- user facts
- preferences
- project context
- people
- decisions
- tasks
- notes

Search is SQLite FTS5. Queries are sanitized into a small OR query over
meaningful words. Prompt context includes high-priority tasks, relevant recalled
memories, and important memories.

The memory is global by default. Tasks can have a `project` string, and notes can
have a `topic`, but there is no Zayn-style hard project scope or source/evidence
separation.

Memory updates do not require user confirmation. The LLM can emit
`[ACTION:REMEMBER]`, and the backend also runs background memory extraction
after conversations.

Compared to Zayn:

- Zayn's Project Memory is scoped to a project.
- Zayn separates memory from evidence and source notes.
- Zayn creates memory proposals and requires accept/reject.
- Zayn mirrors accepted memory to Obsidian Working Memory.
- Zayn should preserve this safer structure.

## 6. macOS Integrations

Calendar access reads Apple Calendar through AppleScript. It can auto-discover
calendar names and bulk-read event dates/summaries, then filter for today's
events in Python. It is read-only in the observed implementation.

Mail access is explicitly read-only. It can launch Mail, read account names,
unread counts, recent messages, unread messages, search by subject/sender, and
read a matched message body. It does not send, delete, move, or modify messages.

Notes access is read/create only. It can list recent notes, search notes by
title, read a matched note, create a new Apple Note, and list folders. It cannot
edit or delete existing notes.

AppleScript is also used for Terminal, browser opening, active window detection,
and synthetic keystrokes. Those are write-capable or control-capable and should
be considered higher risk than Calendar/Mail reads.

Safe ideas to adapt into Zayn:

- read-only Calendar summary with explicit permission
- read-only Mail unread/recent summary with explicit permission
- visible permission/status panel for external app integrations
- local task/reminder planning inside Zayn before external writes

Risky ideas:

- synthetic keystrokes into Terminal
- auto-opening or controlling browsers from voice
- creating Apple Notes without preview
- screenshot capture without a visible user action
- Claude CLI spawning without strong confirmation

## 7. Licensing And Reuse Risk

Jarvis's license allows personal, educational, and non-commercial use, copying,
modification, and running. It prohibits commercial use and derivative works for
commercial purposes without a separate license. It also requires attribution in
copies or substantial portions.

Zayn can safely reuse ideas at the architectural level:

- voice event loop
- typed action registry concept
- TTS response playback
- memory/search concept
- visible state machine
- permissioned Apple integration categories
- Claude Code prompt preparation as an optional workflow

Zayn should avoid copying implementation code directly, especially if Zayn may
later be distributed, sold, or open-sourced. To keep Zayn clean:

- keep Jarvis under ignored `_reference/`
- document inspirations in research docs
- implement Zayn-native code from Zayn's own architecture
- use typed interfaces and tests rather than ported code
- avoid Jarvis names, persona, prompts, visual identity, and code structure
- flag any future desire to reuse exact code as requiring license review
