# Zayn Voice + Action Layer Spec

## 1. Product Vision

Zayn should gain a voice-first action layer that lets Salim talk to Zayn
naturally while reading, studying, organizing projects, writing Obsidian notes,
using TTS, and controlling project workflows. It should feel intelligent and
elegant, but remain local-first, privacy-aware, and grounded in Zayn's
document/project architecture.

This is inspired by Jarvis, but it is not a Jarvis clone. Zayn's advantage is
not general system command theatrics. Zayn's advantage is deep local context:
current PDF passage, parsed source segments, project context packs, Project Map,
Project Memory, Obsidian note destinations, activity history, and read-aloud.

## 2. Core User Flows

### Push-To-Talk Voice Question

The user presses and holds a Zayn mic button or a Zayn-scoped shortcut. Zayn
records only during that gesture, transcribes the utterance, displays the
transcript, and sends it with a context snapshot.

### Ask About Current PDF Passage

If the reader has selected text, Zayn captures that exact selection and asks the
document assistant. The response names the source context and offers follow-up
actions: speak, save to Obsidian preview, trace terms, or open in full chat.

### Ask About Active Project

When a project is active, Zayn routes the question through project chat using
project instructions, Project Memory, Project Map, context pack, active source,
and relevant source segments.

### Ask Zayn To Summarize Project State

Zayn summarizes the project's open questions, source coverage, current memory,
recent conversation, and useful next actions. This should produce a previewable
project synthesis when the user asks to save it.

### Ask Zayn To Trace A Term

The user says "trace this term" or "where else does this appear?" Zayn searches
the current document, project sources, Project Map, and relevant Obsidian notes,
then returns a concise map with source links.

### Ask Zayn To Save A Note To Obsidian

Zayn creates an Obsidian note preview. It shows destination, title, body, links,
and routing rationale. The user must explicitly apply the write.

### Ask Zayn To Create A Project Synthesis

Zayn creates a synthesis preview grounded in project sources. It can include
tensions, source comparisons, unresolved questions, and next reading steps. It
does not write until applied.

### Ask Zayn To Read Selected Text Aloud

Zayn sends the selected text to the existing TTS provider and plays it through
the read-aloud controls. It pauses competing playback.

### Ask Zayn To Reprocess A PDF With A Parser

Zayn proposes a parser action, explains expected effects, and asks for
confirmation before queueing reprocessing. It does not silently overwrite
existing extracted data.

### Ask Zayn To Open A Project/Source/Note

Zayn resolves the target and opens it inside Zayn. If multiple matches exist, it
asks the user to choose. Opening internal Zayn views is a safe read-only action.

### Ask Zayn To Create A Reminder/Task Inside Zayn

Zayn proposes a local task with title, due date, priority, linked project/source,
and notes. The user confirms creation.

### Ask Zayn To Prepare A Claude Code Prompt

Zayn packages project state, constraints, protected files, current git risk, and
requested work into a prompt preview. The user can copy/use it manually or later
approve a controlled launch.

### Ask Zayn To Launch A Controlled Claude Code Task

Only after a strong confirmation, Zayn may launch a controlled Claude Code task.
This is a late phase. It must show command, working directory, allowed files,
protected files, whether permissions are skipped, and expected outputs.

## 3. Privacy Model

Required defaults:

- no always-on microphone
- push-to-talk or explicit wake button only
- no silent screen capture
- no silent Mail/Calendar/Notes reading
- any external app integration must be clearly permissioned
- Mail is read-only unless explicitly changed later
- Obsidian writes use Zayn's preview/apply safety pattern
- Project Memory updates are proposed and accepted/rejected
- API keys stay in local settings/environment and are never hardcoded
- transcript retention is visible and configurable
- local runtime data stays under `~/Library/Application Support/com.zayn/data`

Every voice request should have a context disclosure:

- selected passage
- active document
- active project
- external app context, if any
- whether audio/transcript will be sent to a cloud provider

## 4. Technical Architecture

### Frontend Voice Components

Proposed components:

- `VoiceActionPanel`: compact shell for collapsed/expanded voice mode.
- `VoiceMicButton`: push-to-talk control and recording state.
- `VoiceTranscriptPreview`: partial/final transcript display.
- `VoiceEventLog`: compact status list for actions and previews.
- `VoiceActionProposal`: confirmation UI for proposed actions.
- `VoiceAudioIndicator`: speak/listen/think visualization.

The frontend should snapshot context at submit time:

- selected text and page/segment metadata
- active document
- active project
- active source
- current conversation id
- playback state
- selected note destination, if relevant

### Backend WebSocket Route

Add a dedicated route after the UI shell is approved:

```text
/ws/voice
```

This route should accept typed events and return typed events. Each event should
include:

- `event_id`
- `request_id`
- `type`
- `created_at`
- `scope`
- `payload`

The route should not directly execute high-risk actions. It should propose
actions and wait for explicit confirmation events.

### Speech Recognition Options

Possible STT providers:

- browser `MediaRecorder` upload to local backend
- local Whisper-style provider
- Apple Speech via future native/Tauri helper
- cloud STT provider as opt-in

The provider abstraction should live under a future `engine/transcription/`
module and be configured through local settings.

### TTS Provider Abstraction

Use existing Zayn TTS:

- `engine/tts/service.py`
- `engine/api/routes/tts.py`
- existing cache discipline
- existing playback controls

Voice mode may add an ad hoc assistant-response TTS endpoint or reuse stored
assistant message TTS once responses are persisted.

### Message/Event Protocol

The event protocol should separate:

- transcripts
- assistant text
- assistant audio
- action proposals
- action confirmations
- action execution progress
- memory proposals
- Obsidian previews

This keeps UI state inspectable and prevents model text from becoming a command
language.

### Action Registry

Add a Zayn action registry with typed actions:

- `open_document`
- `open_project`
- `open_source`
- `ask_document`
- `ask_project`
- `read_selected_text`
- `create_task_proposal`
- `create_obsidian_preview`
- `create_project_synthesis_preview`
- `create_memory_proposal`
- `prepare_claude_code_prompt`
- future `launch_claude_code_task`
- future `read_calendar`
- future `read_mail_summary`

Actions should declare:

- input schema
- output schema
- safety level
- confirmation requirement
- preview capability
- audit/activity logging behavior

### Confirmation Gates

Dangerous or write-capable actions must require explicit confirmation. Shell and
Claude Code actions require strong confirmation: the user sees exact working
directory, command, prompt, file safety notes, and permission mode.

### Connections To Existing Zayn Features

Project chat:

- route project questions through `engine/api/routes/projects.py`
- reuse `engine/projects/chat_service.py`
- include context pack usage in trace metadata

TTS/read-aloud:

- route selected text and assistant replies through existing TTS service
- prevent overlapping playback

Obsidian writing:

- voice can create previews only
- apply remains explicit
- reuse Knowledge Weaving routing and validation

Project Memory and Project Map:

- voice can propose memory updates
- voice can query Project Map and summarize state
- accepted memory remains managed by existing store

Companion Mode:

- future companion mode from Clicky can be the visual shell
- voice/action layer becomes the command and event backend for that companion

## 5. Event Protocol Draft

Common envelope:

```json
{
  "event_id": "evt_...",
  "request_id": "req_...",
  "type": "assistant_text.delta",
  "created_at": "2026-06-03T00:00:00Z",
  "scope": {
    "document_id": "doc_...",
    "project_id": "proj_...",
    "conversation_id": "conv_..."
  },
  "payload": {}
}
```

Draft event types:

| Event | Direction | Payload |
| --- | --- | --- |
| `user_transcript.partial` | client -> server or server -> client | `text`, `confidence`, `provider` |
| `user_transcript.final` | client -> server | `text`, `context_snapshot`, `language`, `provider` |
| `assistant_text.delta` | server -> client | `text_delta` |
| `assistant_text.final` | server -> client | `text`, `citations`, `trace` |
| `assistant_audio.chunk` | server -> client | `audio_base64` or `audio_url`, `mime_type`, `sequence` |
| `assistant_audio.done` | server -> client | `duration_ms`, `cache_key` |
| `action.proposed` | server -> client | `action_id`, `action_type`, `title`, `summary`, `safety_level`, `preview` |
| `action.confirmed` | client -> server | `action_id`, `confirmation_text`, `confirmed_at` |
| `action.rejected` | client -> server | `action_id`, `reason` |
| `action.started` | server -> client | `action_id`, `started_at` |
| `action.progress` | server -> client | `action_id`, `message`, `percent` |
| `action.completed` | server -> client | `action_id`, `result`, `activity_id` |
| `action.failed` | server -> client | `action_id`, `error`, `retryable` |
| `memory.proposal_created` | server -> client | `proposal_id`, `project_id`, `summary`, `preview` |
| `obsidian.preview_created` | server -> client | `preview_id`, `destination`, `title`, `body_preview` |

## 6. Action Safety Levels

| Level | Definition | Examples | Required gate |
| --- | --- | --- | --- |
| Safe read-only actions | Reads Zayn-local state or opens Zayn-local UI without mutating data. | Open source, ask current document, summarize current project. | No confirmation, but show context. |
| Local Zayn-only write actions | Writes inside Zayn runtime data or Obsidian through known safe flows. | Create task, create memory proposal, create Obsidian preview/apply. | Preview/apply or confirm. |
| External app read actions | Reads local external apps after permission. | Calendar summary, Mail unread count, Apple Notes search. | Permission plus per-request visibility. |
| External app write actions | Creates or modifies external app data. | Create Calendar event, create Apple Note, create Reminder. | Explicit confirmation and preview. |
| Shell/Claude Code actions | Runs commands or launches coding agents. | Prepare prompt, spawn Claude Code, run parser command. | Strong confirmation; show command, cwd, risks. |
| Dangerous actions to avoid entirely | Destructive, broad, hidden, or permission-skipping operations. | Delete emails/files, silent screen capture, `rm -rf`, skipped Claude permissions by default, sending mail. | Do not implement without a separate safety design. |

## 7. Implementation Phases

Phase 1: Research + no-code spec only.

Phase 2: Voice UI shell without backend actions. Add visible states, context
chips, transcript placeholder, and action proposal mock UI.

Phase 3: Push-to-talk transcription. Add microphone permission UX, transcript
preview, and provider settings.

Phase 4: WebSocket assistant response. Stream text responses grounded in current
document/project context.

Phase 5: TTS response playback. Speak assistant replies through existing Zayn
TTS and playback controls.

Phase 6: Zayn action registry for safe internal actions. Support read-only
opens, document/project asks, and local task proposals.

Phase 7: Obsidian preview/apply voice actions. Voice can request note creation,
but writes stay preview/apply.

Phase 8: Claude Code prompt preparation. Generate prompt previews from Zayn
context and safety constraints.

Phase 9: Optional controlled Claude Code spawning. Require strong confirmation
and never skip permissions by default.

Phase 10: Optional Apple Calendar/Mail/Notes integration. Begin read-only and
permissioned; Mail remains read-only.
