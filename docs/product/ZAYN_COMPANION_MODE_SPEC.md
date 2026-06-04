# Zayn Companion Mode Spec

## 1. Product Vision

Zayn Companion Mode is a small, elegant, privacy-aware research companion that
floats beside the user's reading and project workflow. It can be summoned when
needed, answer from the current Zayn document/project/source, read selected text
aloud, and help create Obsidian notes without forcing the user into a large chat
drawer.

The companion is inspired by Clicky's immediacy, but it is Zayn-native:

- It prefers internal Zayn context over screen capture.
- It is explicit about listening, thinking, speaking, and writing.
- It never writes to Obsidian without preview and apply.
- It feels calm, serious, and beautiful: a research instrument, not a demo toy.

The ideal feeling: Zayn is close at hand while the user reads. It can answer a
question, preserve a thought, or speak a passage without breaking the study flow.

## 2. Core User Flows

### Summon Zayn Companion

The user clicks a compact companion button or uses a Zayn-scoped shortcut. A
small panel opens near the reading surface. It shows:

- Current scope: document, selected passage, active project, or no context.
- Assistant readiness.
- Primary input.
- Quick actions relevant to the current context.

Phase 1 should keep the companion inside the main Zayn window. A later phase can
make it a separate Tauri floating window.

### Push-To-Talk Question

The user holds a microphone button, speaks, and releases. Zayn transcribes only
that utterance, displays the transcript, and asks for confirmation or sends it
depending on the selected setting.

Privacy behavior:

- No always-on microphone.
- Visible recording state.
- Clear cancel affordance.
- Transcript visible before or immediately after send.

### Ask About Current PDF Passage

If the user selected text in the reader, the companion shows a compact context
chip such as "Selected passage, page 12". The user asks a question or clicks
"Explain". Zayn sends the selected context through the existing document ask
flow.

The response should include:

- A concise answer.
- The source passage reference.
- Follow-up actions: read aloud, save as source-local note, turn into question,
  weave into knowledge.

### Ask About Current Project

When a project is active, the companion can ask through project chat. It should
use:

- Project instructions.
- Working Memory.
- Project Map.
- Context pack.
- Active source and source segments.
- Relevant universal knowledge notes.

The companion should show the project scope clearly, so the user knows whether
Zayn is answering as document assistant or project assistant.

### Save Explanation To Obsidian

From a companion answer, the user chooses "Save". Zayn opens a note preview,
using the Knowledge Weaving pipeline.

The user sees:

- Proposed title.
- Destination.
- Note type.
- Links to be used or created.
- Missing-link actions.
- Apply button.

No companion flow silently writes to the vault.

### Create A Source-Local Note

When the context is a selected passage or active source in a project, "Source
note" routes to the source-local folder. In project mode, this should map to the
project source pack destination.

### Create A Universal Knowledge Note

When the answer is reusable beyond the current source, "Knowledge note" routes
to the universal knowledge destination. The companion should make this a
deliberate user choice, not an automatic guess.

### Ask Zayn To Read Selected Text Aloud

With selected text, the user clicks speak. Zayn generates or streams speech via
the existing TTS provider abstraction and shows playback controls. This should
not require creating a permanent assistant message unless the implementation
chooses to cache the spoken item as an activity.

### Ask Zayn To Explain A Difficult Paragraph

The companion detects selected context or active segment and offers "Explain".
The prompt should ask for a clear explanation, key terms, and why the paragraph
matters in the document/project.

### Ask Zayn To Highlight Where A Setting/Action Lives

The user asks "where do I change TTS voice?" or "where is Knowledge Weaving?"
Zayn responds and highlights the relevant UI target inside Zayn.

Early implementation should use semantic UI targets, not screenshot coordinates:

- `settings.assistant`
- `settings.tts`
- `reader.knowledge-weave`
- `sidebar.projects`
- `workspace.ask`

## 3. Privacy Model

Companion Mode must keep Zayn's local-first trust model:

- No always-on microphone.
- No silent screen capture.
- Only capture context after explicit user action.
- Prefer Zayn internal context first: selected PDF passage, active document,
  active project, source notes, Working Memory, and Project Map.
- External screenshot capture is optional, late-phase, and visibly indicated.
- Store minimal runtime data locally.
- Do not add external analytics.
- Do not add a mandatory proxy backend.
- Do not hardcode API keys.
- Obsidian writes remain preview-first and apply-only.

The companion should include a small context disclosure line. Examples:

- "Using selected passage."
- "Using current document and active segment."
- "Using project: Islamic Bioethics."
- "Using screenshot: off."

## 4. UI/UX Direction

The companion should feel like a quiet research presence:

- Compact, calm, and readable.
- Serious typography and restrained motion.
- Clear state changes for listening, thinking, speaking, and saved.
- No mascot-heavy language.
- No cluttered developer controls in the primary surface.
- Quick actions should appear only when they are useful.

Suggested shape:

- A small floating capsule labeled "Zayn" when collapsed.
- Expanded panel with a context header, input, and 3-5 contextual actions.
- A thin activity strip for listening/thinking/speaking.
- Response cards that are compact and scroll only when necessary.
- Note actions grouped behind a save button that opens preview.

The companion should not replace the existing workspace drawer. It should be
the fast surface; the drawer remains the deeper conversation and management
surface.

## 5. Technical Architecture

### Frontend Components

Proposed files:

- `apps/web/src/components/CompanionMode.tsx`
  Main shell, collapsed/expanded states, context chips, input, quick actions,
  response preview, and status.

- `apps/web/src/components/CompanionResponse.tsx`
  Compact answer rendering with actions: speak, save, open in workspace.

- `apps/web/src/hooks/useCompanionContext.ts`
  Builds a frontend context snapshot from selected document, selected passage,
  active segment, active project, assistant status, and playback state.

- `apps/web/src/hooks/usePushToTalk.ts`
  Phase 2 microphone recorder and state machine.

- `apps/web/src/components/ZaynSpotlight.tsx`
  Phase 6 or earlier internal UI highlight layer for known Zayn targets.

`App.tsx` should mount the shell and pass the same state already used by
`WorkspacePanel`: selected document, active segment, selected reader context,
assistant status, and handlers.

### Tauri Window And Permissions

Phase 1:

- No new Tauri permissions.
- Render inside the main webview.

Later floating window:

- Add a companion window to `tauri.conf.json` or create it from Rust.
- Keep it transparent or compact only if the platform behavior is stable.
- Avoid global shortcuts until the focused-window companion is useful.

Microphone:

- Browser/Tauri WebView microphone permission for `MediaRecorder`, or a Tauri
  audio plugin/native command if needed.

Global shortcut:

- Add only after design approval.
- Requires explicit Tauri plugin/capability and macOS permission review.

Screen-aware mode:

- Phase 6 only.
- Prefer Zayn-window capture or internal state.
- If external capture is added, use a visible capture indicator and a narrow
  capture command.

### Backend Services

Use existing services where possible:

- Document questions: `engine/api/routes/assistant.py`.
- Project questions: `engine/api/routes/projects.py` and
  `engine/projects/chat_service.py`.
- Project context: `engine/projects/context_engine.py` and context packs.
- Notes: `engine/knowledge_weaving/service.py`.
- TTS: `engine/api/routes/tts.py` and `engine/tts/service.py`.
- Actions: `engine/api/routes/actions.py`.

Potential new services:

- `engine/api/routes/transcription.py`
- `engine/transcription/service.py`
- `engine/transcription/providers/base.py`
- `engine/transcription/providers/local_whisper.py`
- `engine/transcription/providers/apple_speech.py` or equivalent future native path
- `engine/api/routes/companion.py` only if orchestration needs a dedicated API.

### Data Models

Suggested frontend/backend concepts:

- `CompanionContextSnapshot`
  - `scope`: `document`, `project`, `selection`, `none`
  - `document_id`
  - `document_title`
  - `active_segment_id`
  - `selected_context`
  - `project_id`
  - `project_title`
  - `context_disclosure`

- `CompanionRequest`
  - `input_type`: `typed`, `voice`
  - `question`
  - `mode`
  - `context_snapshot`
  - `conversation_id`
  - `requested_action`

- `CompanionResponse`
  - `answer`
  - `scope`
  - `conversation_id`
  - `message_id`
  - `context_trace`
  - `suggested_actions`
  - `spotlight_target`

For Phase 1, these can remain TypeScript-local and use existing response
schemas. Backend models should be added only when the companion needs dedicated
orchestration.

### API Routes

Phase 1 can reuse:

- `POST /documents/{document_id}/ask`
- `POST /projects/{project_id}/ask`
- Knowledge Weaving preview/apply routes already called by `KnowledgeWeaveModal`
- `POST /tts/messages/{document_id}/{conversation_id}/{message_id}`

Future routes:

- `POST /transcription/sessions` or `POST /transcription/audio`
- `POST /tts/ad-hoc` for selected text/read-aloud not tied to a segment/message
- `POST /companion/command` if one route should dispatch document/project/action
  commands after the architecture stabilizes

## 6. Implementation Phases

### Phase 1: Companion Shell UI Only

Build the companion shell inside the main Zayn window.

Capabilities:

- Open/collapse companion.
- Show current context.
- Accept typed question.
- Use document ask when a document is active.
- Optionally route to project ask if active project state is available.
- Show answer.
- Hand off "Save" to Knowledge Weaving preview.
- Hand off "Open in Zayn" to workspace drawer.

No microphone, no global shortcut, no screen capture.

### Phase 2: Push-To-Talk And Transcription

Add explicit hold-to-talk in the companion.

Capabilities:

- Record while pressed.
- Show recording state and audio level if feasible.
- Send audio to backend transcription provider.
- Show transcript before send or immediately after send.

Backend:

- Add transcription provider abstraction.
- Prefer local/private provider options where feasible.
- Cloud STT optional and clearly labeled.

### Phase 3: Current Document/Project Context Injection

Make companion context robust.

Capabilities:

- Snapshot selected passage.
- Use active segment if no selection.
- Use active project, source, Project Map, context pack, and Working Memory.
- Show trace/disclosure in compact form.

### Phase 4: TTS Response And Read-Aloud Integration

Use Zayn's existing TTS services for companion speech.

Capabilities:

- Speak companion answer.
- Read selected text aloud.
- Show playback state.
- Stop/cancel speech.

Possible backend addition:

- Ad hoc selected-text TTS endpoint with bounded caching.

### Phase 5: Obsidian Note Actions

Make note creation feel native and safe.

Capabilities:

- Save explanation to Obsidian.
- Create source-local note.
- Create universal knowledge note.
- Create project synthesis/question/output when project context suggests it.
- Always preview before apply.

### Phase 6: Optional Screen-Aware Mode

Add screen awareness only after the core companion is valuable without it.

Capabilities:

- Explicit capture button.
- Visible capture indicator.
- Prefer Zayn-window capture.
- External screen capture disabled by default.
- Internal UI spotlight based on semantic targets.

This phase must be separately approved before implementation.

## Recommended First Build

Start with Phase 1: Companion shell UI only.

It delivers the product feeling without taking on privacy, permission, audio, or
native-window risk. It also lets Zayn reuse its strongest existing systems:
selected reader context, document ask, project context, TTS, actions, and
Knowledge Weaving preview/apply.
