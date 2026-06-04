# Zayn Companion, Voice, and Action Architecture

## Goal

This architecture describes a Zayn-native companion and voice/action system. It
borrows product lessons from Clicky and architectural lessons from Jarvis, but
keeps Zayn's existing document, project, Obsidian, TTS, and local-first safety
model at the center.

The first version should be an in-app companion shell. Microphone, WebSocket,
external app, screen capture, global overlay, and Claude Code behaviors should
arrive only in later approved phases.

## Frontend Components

Proposed component locations:

- `apps/web/src/components/CompanionShell.tsx`
  Main companion surface. Owns collapsed/expanded layout, local companion state,
  context disclosure, command input, latest response, and action previews.

- `apps/web/src/components/CompanionOrb.tsx`
  Small visual state marker for idle, listening, thinking, speaking, and action
  pending. Restrained and study-focused, not a mascot.

- `apps/web/src/components/CompanionPanel.tsx`
  Expanded companion panel containing context chips, input, quick actions,
  response preview, and controls.

- `apps/web/src/components/CompanionCommandInput.tsx`
  Typed input for asking the current document, active selection, or active
  project. Phase 1 should use text only.

- `apps/web/src/components/CompanionVoiceButton.tsx`
  Future hold-to-talk control with visible recording state, cancel behavior, and
  transcript handoff.

- `apps/web/src/components/CompanionContextChips.tsx`
  Displays selected passage, active document, active segment, active project,
  active question, source role, and playback state.

- `apps/web/src/components/CompanionActionPreview.tsx`
  Shows proposed actions with title, summary, safety level, destination or
  target, and confirmation controls.

- `apps/web/src/components/CompanionStateIndicator.tsx`
  Standard indicator for `idle`, `listening`, `thinking`, `speaking`,
  `action_pending`, `writing_preview`, and `error`.

- `apps/web/src/components/CompanionTtsControls.tsx`
  Compact controls for speaking an answer or selected text, linked to existing
  TTS generation and playback behavior.

- `apps/web/src/components/ActionConfirmationDialog.tsx`
  Shared dialog for Level 2 and higher actions. It should show the exact action,
  target, expected writes, permissions, and rollback notes.

- `apps/web/src/hooks/useCompanionContext.ts`
  Builds a frontend snapshot from `App.tsx` state: selected document, active
  segment, reader selection, active project, active question, source roles,
  assistant status, and playback state.

- `apps/web/src/api/voiceSocket.ts`
  Future typed WebSocket client for companion/voice events.

Phase 1 should mount `CompanionShell` from `apps/web/src/App.tsx`, because
`App.tsx` already owns selected document, selected reader context,
`playback.activeSegmentId`, assistant status, settings modal state, and the
document ask handler. Project state currently lives mostly in
`ProjectWizard.tsx`; the first implementation may either expose active project
state upward or keep project companion routing for a later phase.

## Backend Services

Existing services to reuse:

- Document assistant:
  `engine/api/routes/assistant.py` and existing document conversation storage.

- Project assistant:
  `engine/api/routes/projects.py` and `engine/projects/chat_service.py`.

- Project context:
  `engine/projects/context_engine.py`, `engine/projects/context_pack.py`,
  `engine/projects/map_service.py`, and project memory stores.

- TTS:
  `engine/api/routes/tts.py` and `engine/tts/service.py`.

- Actions:
  `engine/api/routes/actions.py`, `engine/actions/registry.py`, and
  `engine/actions/executor.py`.

- Obsidian preview/apply:
  `engine/knowledge_weaving/service.py`,
  `engine/api/routes/knowledge_weaving.py`, and
  `apps/web/src/components/KnowledgeWeaveModal.tsx`.

Potential new modules:

- `engine/api/routes/companion.py`
  Optional orchestration route if document/project/action routing becomes too
  complex for the frontend to coordinate.

- `engine/api/routes/voice.py`
  Future WebSocket route for voice events, assistant deltas, TTS readiness,
  action proposals, and progress.

- `engine/companion/service.py`
  Resolves companion commands into document ask, project ask, TTS, Knowledge
  Weaving preview, or action proposal operations.

- `engine/voice/service.py`
  Coordinates voice request lifecycle after transcription.

- `engine/transcription/service.py`
  Provider abstraction for transcription.

- `engine/transcription/providers/base.py`
  Shared provider protocol.

- `engine/transcription/providers/local_whisper.py`
  Future local/private provider path.

- `engine/transcription/providers/apple_speech.py`
  Future Apple-native path if a Tauri/native helper is added.

- `engine/tts/ad_hoc.py`
  Optional selected-text or companion-answer TTS helper if the existing message
  and segment endpoints are not enough.

- `engine/actions/safety.py`
  Safety levels, confirmation policies, and audit metadata.

- `engine/context/project_resolver.py`
  Thin companion-facing wrapper around project context selection.

- `engine/context/document_resolver.py`
  Thin companion-facing wrapper around active document/segment/selection.

- `engine/obsidian/preview_bridge.py`
  Optional helper around Knowledge Weaving for companion action proposals.

## Event Protocol

Future voice/WebSocket events should use a typed envelope:

```json
{
  "event_id": "evt_...",
  "request_id": "req_...",
  "type": "assistant.text_delta",
  "created_at": "2026-06-03T00:00:00Z",
  "scope": {
    "document_id": "doc_...",
    "project_id": "proj_...",
    "conversation_id": "conv_..."
  },
  "payload": {}
}
```

Required event types:

| Event | Direction | Purpose |
| --- | --- | --- |
| `companion.opened` | client to server optional | Companion became visible. |
| `companion.closed` | client to server optional | Companion was dismissed. |
| `voice.recording_started` | client to server | User explicitly began push-to-talk. |
| `voice.recording_stopped` | client to server | User released or stopped recording. |
| `transcript.partial` | client/server to UI | Interim text for visible feedback. |
| `transcript.final` | client to server | Final transcript with context snapshot. |
| `assistant.thinking` | server to client | Request accepted and context is being built. |
| `assistant.text_delta` | server to client | Streaming answer text. |
| `assistant.text_final` | server to client | Final answer with trace and suggested actions. |
| `tts.started` | server/client to UI | TTS generation or playback began. |
| `tts.audio_ready` | server to client | Audio URL or chunk metadata is ready. |
| `tts.completed` | client/server to UI | Playback completed. |
| `action.proposed` | server to client | Typed action proposal created. |
| `action.requires_confirmation` | server to client | UI must ask for confirmation. |
| `action.confirmed` | client to server | User confirmed a specific action. |
| `action.started` | server to client | Confirmed action began. |
| `action.progress` | server to client | Long-running action progress. |
| `action.completed` | server to client | Action finished with result. |
| `action.failed` | server to client | Action failed with recoverable detail. |
| `obsidian.preview_created` | server to client | Knowledge Weaving preview is ready. |
| `memory.proposal_created` | server to client | Project memory proposal is ready for review. |

Events must not use model text as a command language. Assistant text can
suggest actions, but only typed `action.proposed` events can enter the action
confirmation pipeline.

## Safety Gates

Actions should declare a safety level:

| Level | Name | Examples | Policy |
| --- | --- | --- | --- |
| Level 0 | Read-only UI actions | Open companion, open drawer, highlight UI target, switch tab | No confirmation, no external data. |
| Level 1 | Internal Zayn actions | Ask document, ask project, open source, summarize project state, trace term | Usually no confirmation, but context disclosure required. |
| Level 2 | Obsidian preview/apply writes | Create note preview, project synthesis preview, apply note, update Project Map | Preview first. Apply requires explicit user action. |
| Level 3 | External app reads | Calendar read, Mail summary, Apple Notes search | Disabled by default. Visible permission and one-shot disclosure. |
| Level 4 | External app writes | Calendar event, Apple Reminder, Apple Notes create | Strong confirmation with exact target and content. |
| Level 5 | Shell/Claude Code actions | Prepare prompt, launch Claude Code, run command, browser automation | Prompt preview first. Launch requires strong confirmation and separate approval. |
| Level 6 | Forbidden/dangerous actions | Permission skipping, destructive shell commands, silent screen capture, silent Mail reads, silent memory writes | Not implemented. Must be rejected. |

Strong confirmation should show:

- action type
- exact target
- expected reads
- expected writes
- working directory, if any
- protected files, if any
- command/prompt, if any
- rollback plan
- whether external providers receive data

## Context Model

Companion context should be snapshotted at submit time so the answer does not
drift if the user changes views while a request is running.

Context sources, in priority order:

1. Selected passage from `ReaderView`.
2. Active document metadata.
3. Current page, active segment, or section.
4. Active project.
5. Active project question.
6. Source roles and project source summaries.
7. Working Memory.
8. Project Map.
9. Project context pack.
10. Project source summaries and source-local notes.
11. Relevant `02 Knowledge` notes.
12. Current TTS/read-aloud state.
13. Current conversation summary and recent messages.

Every request should display a compact disclosure such as:

- `Using selected passage from Document Title.`
- `Using active project: Islamic Bioethics.`
- `Using active source and Project Map.`
- `Using screenshot: off.`

The backend should continue exposing trace metadata. For project questions,
`engine/projects/chat_service.py` already returns a `context_trace` with
project instructions, Working Memory, context pack usage, project notes, source
segments, universal knowledge, selected context, and active question signals.

## Privacy Model

Required defaults:

- No always-on mic by default.
- No silent screenshot capture.
- No silent Mail, Calendar, or Notes access.
- No silent Obsidian writes.
- No automatic project memory updates without proposals.
- No Claude Code spawning without explicit confirmation.
- All sensitive actions visible in UI.
- Provider keys remain in local settings/environment.
- Runtime data remains under `~/Library/Application Support/com.zayn/data`.
- Reference repos remain references only.

Voice-specific requirements:

- Recording starts only from explicit press/hold or explicit click.
- Recording state is visible.
- Transcript is visible.
- The user can cancel before send where feasible.
- Settings must disclose transcription provider and whether audio/text leaves
  the machine.

External-app requirements:

- Mail body reads must not happen unless the user asks for that specific read.
- Calendar/Mail/Notes integrations must be off by default.
- External writes require strong confirmation.
- Apple Notes should not replace Obsidian as Zayn's note destination.

Screen/context requirements:

- Internal Zayn state is the default context.
- Zayn-window capture, if added, must be explicit and visible.
- All-screen capture is a late optional mode and must be separately approved.

## Phase 1 Architecture Boundary

Phase 1 should not need a backend companion route. It can:

- mount a React companion shell in `App.tsx`
- show context chips from existing frontend state
- accept typed questions
- call the existing document ask handler
- open existing Knowledge Weaving preview UI
- show disabled voice/action states as future affordances

Phase 1 should not:

- request microphone permission
- add WebSocket routes
- add Tauri windows or global shortcuts
- add screen capture
- call Apple app integrations
- change Obsidian write behavior
- spawn Claude Code
