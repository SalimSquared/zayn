# Zayn Companion, Voice, and Action Roadmap

## Roadmap Principle

Each phase should deepen Zayn's existing strengths before expanding permission
surface. The roadmap starts with an in-app shell and ends with optional,
high-risk integrations only after safety gates and user value are proven.

## Phase 0: Repo Safety and Design Audit

User value:

- Confirms the current app state and prevents accidental damage in a dirty repo.
- Makes the first implementation small enough to review and roll back.

Technical tasks:

- Run `git status --short`.
- Confirm `_reference/` remains ignored.
- Re-read Clicky and Jarvis research docs.
- Re-check current Zayn anchors in `App.tsx`, `AssistantPanel.tsx`,
  `ReaderView.tsx`, `ProjectWizard.tsx`, `KnowledgeWeaveModal.tsx`,
  `PlaybackBar.tsx`, `engine/api/routes/projects.py`,
  `engine/api/routes/tts.py`, `engine/api/routes/actions.py`, and
  `engine/knowledge_weaving/service.py`.
- Create a small implementation checklist before touching app code.

Files likely touched:

- Planning docs only.

Risks:

- Dirty worktree contains unrelated changes.
- Private local files are untracked.

Tests needed:

- None unless implementation starts.

What not to build yet:

- Any app code.

## Phase 1: In-App Companion Shell UI Only

User value:

- Gives Zayn a small, fast companion surface without new permissions.
- Lets the user feel the Clicky-inspired companion shape inside Zayn.

Technical tasks:

- Add `CompanionShell`, `CompanionOrb`, `CompanionPanel`,
  `CompanionCommandInput`, `CompanionContextChips`, and
  `CompanionStateIndicator`.
- Mount the shell from `App.tsx`.
- Build context chips for selected passage, active document, active segment,
  assistant readiness, and playback state.
- Include placeholder states for voice and actions without enabling them.
- Keep layout responsive and non-overlapping with the workspace drawer and
  playback bar.

Files likely touched:

- `apps/web/src/App.tsx`
- `apps/web/src/components/CompanionShell.tsx`
- `apps/web/src/components/CompanionOrb.tsx`
- `apps/web/src/components/CompanionPanel.tsx`
- `apps/web/src/components/CompanionCommandInput.tsx`
- `apps/web/src/components/CompanionContextChips.tsx`
- `apps/web/src/components/CompanionStateIndicator.tsx`
- `apps/web/src/hooks/useCompanionContext.ts`
- `apps/web/src/styles.css`
- `apps/web/src/types.ts`

Risks:

- UI overlaps reader, workspace drawer, or playback bar.
- It feels like a duplicate chat drawer instead of a fast surface.

Tests needed:

- `npm run build`
- Focused manual check in desktop and narrow viewport.

What not to build yet:

- Microphone, WebSocket, global shortcut, screen capture, Apple integrations,
  Obsidian writes, Claude Code, browser automation.

## Phase 2: Companion Text Command Routing to Existing Zayn Chat/Context

User value:

- The companion becomes useful for typed questions from current document or
  selection context.

Technical tasks:

- Route typed questions to existing document ask flow.
- Snapshot selected reader context at submit time.
- Show thinking, answer, context trace summary, and errors.
- Add "open in full Zayn" handoff to the workspace drawer.
- Optionally route project questions only if active project state is available
  outside `ProjectWizard`.

Files likely touched:

- `apps/web/src/App.tsx`
- `apps/web/src/components/CompanionShell.tsx`
- `apps/web/src/api/client.ts`
- `apps/web/src/types.ts`
- possibly `apps/web/src/components/WorkspacePanel.tsx`

Risks:

- Conversation history fragments between companion and drawer.
- Selection changes while a request is running.

Tests needed:

- Existing assistant tests if touched.
- `npm run build`.

What not to build yet:

- Dedicated backend companion route unless frontend coordination becomes messy.

## Phase 3: Action Proposal Cards for Safe Internal Actions

User value:

- Zayn can suggest useful next steps without immediately doing them.

Technical tasks:

- Render `CompanionActionPreview` cards.
- Support Level 0 and Level 1 internal actions first: open drawer, open
  document/source, summarize project state, trace term, read current segment.
- Reuse `/actions/propose` and `/actions/{id}/confirm` where appropriate.
- Display action safety level and expected result.

Files likely touched:

- `apps/web/src/components/CompanionActionPreview.tsx`
- `apps/web/src/components/ActionConfirmationDialog.tsx`
- `apps/web/src/api/client.ts`
- `engine/actions/registry.py`
- `engine/api/routes/actions.py`

Risks:

- Action cards become clutter.
- "Internal" actions accidentally perform writes.

Tests needed:

- Action API tests.
- Frontend build.

What not to build yet:

- External app reads/writes, shell actions, model-text execution tags.

## Phase 4: Obsidian Preview/Apply Companion Actions

User value:

- A companion answer can become a source note, project synthesis, project
  question, or universal knowledge note safely.

Technical tasks:

- Add "Save to Obsidian preview" from companion answers.
- Reuse `KnowledgeWeaveModal`.
- Pass `project_id`, `active_document_id`, `selected_context`, conversation,
  and message data where available.
- Make destination and note type explicit.

Files likely touched:

- `apps/web/src/components/CompanionShell.tsx`
- `apps/web/src/components/KnowledgeWeaveModal.tsx`
- `apps/web/src/api/client.ts`
- `engine/api/routes/knowledge_weaving.py`
- `engine/knowledge_weaving/service.py`

Risks:

- Accidentally bypassing preview/apply.
- Ambiguous document versus project destination.

Tests needed:

- Knowledge Weaving preview/apply tests.
- Project Knowledge Weaving destination tests.
- `npm run build`.

What not to build yet:

- Silent writes, automatic memory writes, Apple Notes creation.

## Phase 5: TTS/Read-Aloud Integration Inside Companion

User value:

- The companion can speak an answer or read selected text without leaving the
  study flow.

Technical tasks:

- Add `CompanionTtsControls`.
- Reuse assistant-message TTS when companion answer is stored as a message.
- Add a bounded ad hoc selected-text TTS endpoint only if needed.
- Coordinate with `PlaybackBar` to avoid overlapping playback.

Files likely touched:

- `apps/web/src/components/CompanionTtsControls.tsx`
- `apps/web/src/usePlayback.ts`
- `apps/web/src/components/PlaybackBar.tsx`
- `engine/api/routes/tts.py`
- `engine/tts/service.py`
- `engine/storage/audio_store.py`

Risks:

- Audio overlap.
- Cache growth for arbitrary selected text.

Tests needed:

- TTS route tests.
- `npm run build`.

What not to build yet:

- Auto-speaking every answer by default.

## Phase 6: Push-to-Talk Transcription

User value:

- The user can ask Zayn by voice with an explicit gesture.

Technical tasks:

- Add `CompanionVoiceButton`.
- Add recorder hook using browser/Tauri WebView APIs first.
- Add backend transcription provider abstraction.
- Show transcript before send or immediately after send.
- Add settings disclosure for provider and retention.

Files likely touched:

- `apps/web/src/components/CompanionVoiceButton.tsx`
- `apps/web/src/hooks/usePushToTalk.ts`
- `apps/web/src/api/client.ts`
- `engine/api/routes/transcription.py`
- `engine/transcription/service.py`
- `engine/settings/local_settings.py`
- `apps/web/src/components/AppSettingsModal.tsx`

Risks:

- Microphone trust.
- Provider privacy.
- Audio format issues inside Tauri.

Tests needed:

- Transcription route/provider tests with a fake provider.
- Frontend build.
- Manual mic permission test.

What not to build yet:

- Always-on mic, global hotkey, background listening.

## Phase 7: WebSocket/Event Streaming

User value:

- Voice, assistant text, TTS, actions, and progress feel live.

Technical tasks:

- Add `/ws/voice` or `/ws/companion`.
- Implement typed event envelope.
- Stream assistant text deltas where provider supports it.
- Send action proposals and TTS readiness as events.
- Add reconnect and request lifecycle handling.

Files likely touched:

- `engine/api/routes/voice.py`
- `engine/voice/service.py`
- `apps/web/src/api/voiceSocket.ts`
- `apps/web/src/components/CompanionShell.tsx`

Risks:

- Event ordering bugs.
- Accidental side effects over WebSocket.

Tests needed:

- WebSocket protocol tests.
- Event reducer tests.
- Frontend build.

What not to build yet:

- External action execution over WebSocket.

## Phase 8: Project-Aware Voice Actions

User value:

- Zayn can answer and act inside an active project by voice.

Technical tasks:

- Make active project state globally available.
- Route project voice questions to `engine/projects/chat_service.py`.
- Expose project tools as Level 1 or Level 2 action proposals.
- Include Working Memory, Project Map, context pack, active question, source
  roles, source summaries, and relevant knowledge notes.

Files likely touched:

- `apps/web/src/App.tsx`
- `apps/web/src/components/ProjectWizard.tsx`
- `apps/web/src/hooks/useCompanionContext.ts`
- `engine/api/routes/projects.py`
- `engine/projects/chat_service.py`
- `engine/projects/tools.py`

Risks:

- Active project ambiguity.
- Project actions writing before preview.

Tests needed:

- Project chat API tests.
- Project context pack tests.
- Project tool preview/apply tests.
- Frontend build.

What not to build yet:

- External research/browser automation.

## Phase 9: Visual Guidance/Spotlight System

User value:

- Zayn can show where a feature or setting lives inside the app.

Technical tasks:

- Add semantic target registry.
- Mark key UI elements with stable `data-zayn-target` values.
- Add `ZaynSpotlight` overlay inside the app only.
- Allow companion responses to include typed `spotlight_target` metadata.

Files likely touched:

- `apps/web/src/components/ZaynSpotlight.tsx`
- `apps/web/src/components/AppSettingsModal.tsx`
- `apps/web/src/components/Sidebar.tsx`
- `apps/web/src/components/ReaderView.tsx`
- `apps/web/src/components/WorkspacePanel.tsx`
- `apps/web/src/components/ProjectWizard.tsx`

Risks:

- Fragile target IDs.
- Visual overlap.

Tests needed:

- Frontend build.
- Manual responsive checks.

What not to build yet:

- External screen coordinate pointing.

## Phase 10: Optional Apple Calendar/Mail/Notes Read Integrations

User value:

- Zayn can optionally include planning context from local Apple apps.

Technical tasks:

- Start with Calendar read-only summary.
- Add permission/status UI.
- Keep Mail read-only and limited to counts/summaries unless user requests a
  specific message.
- Keep Apple Notes secondary to Obsidian.

Files likely touched:

- `engine/api/routes/apple.py`
- `engine/integrations/apple/calendar.py`
- future `engine/integrations/apple/mail.py`
- future `engine/integrations/apple/notes.py`
- `apps/web/src/components/AppSettingsModal.tsx`

Risks:

- Highly private data exposure.
- macOS automation permission complexity.

Tests needed:

- Mocked Apple integration tests.
- Settings UI build.

What not to build yet:

- Silent external reads, Apple Mail writes, Apple Notes replacing Obsidian.

## Phase 11: Optional Claude Code Prompt Preparation

User value:

- Zayn can package project context into a safe handoff prompt without running
  shell commands.

Technical tasks:

- Generate prompt previews from project state.
- Include protected files and current git status guidance.
- Include acceptance criteria, tests, and rollback plan.
- Let user review before using the prompt.

Files likely touched:

- `engine/projects/tools.py`
- future `engine/code_tasks/prompt_builder.py`
- `apps/web/src/components/ProjectWizard.tsx`
- `apps/web/src/components/CompanionActionPreview.tsx`

Risks:

- Prompt may include private context.
- User may mistake preview for execution.

Tests needed:

- Prompt builder tests.
- Frontend build.

What not to build yet:

- Claude Code spawning.

## Phase 12: Optional Controlled Claude Code Task Spawning

User value:

- Later, Zayn could launch tightly controlled coding tasks from reviewed project
  prompts.

Technical tasks:

- Require strong confirmation.
- Show command, working directory, allowed files, protected files, permissions,
  prompt, expected outputs, and rollback plan.
- Track task progress and completion.
- Never default to skipped permissions.

Files likely touched:

- future `engine/code_tasks/`
- future `engine/api/routes/code_tasks.py`
- `engine/actions/safety.py`
- `apps/web/src/components/ActionConfirmationDialog.tsx`

Risks:

- Repo mutation.
- Shell command danger.
- Private file exposure.

Tests needed:

- Extensive safety tests.
- Dry-run mode tests.
- Manual approval test.

What not to build yet:

- Any skipped-permission mode or destructive command execution.

## Phase 13: Optional Global Companion Overlay/Screen-Aware Mode

User value:

- Zayn can become available outside the main window after the in-app companion
  proves valuable.

Technical tasks:

- Add a Tauri companion window or overlay only after design approval.
- Add global shortcut only with explicit permission UI.
- Prefer Zayn-window context.
- Add external screen capture as a separate, visible, one-shot action.

Files likely touched:

- `apps/web/src-tauri/src/main.rs`
- `apps/web/src-tauri/tauri.conf.json`
- `apps/web/src-tauri/capabilities/default.json`
- future Tauri plugins/native helpers
- `apps/web/src/components/CompanionShell.tsx`

Risks:

- macOS permission prompts.
- Screen privacy.
- Window positioning and focus bugs.

Tests needed:

- Desktop build.
- Multi-monitor manual tests.
- Privacy indicator checks.

What not to build yet:

- Always-on overlay, silent screen capture, all-app command execution.
