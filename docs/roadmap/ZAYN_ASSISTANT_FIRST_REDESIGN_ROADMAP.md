# Zayn Assistant-First Redesign Roadmap

This roadmap turns the personal assistant OS vision into implementation phases.
It assumes the current app remains functional while the first impression and
assistant routing are redesigned.

Use this command after each code phase unless a phase explicitly has no app
changes:

```bash
cd /Users/salim/kalam-reader/apps/web && npm run build
cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh
```

## Phase 0: Cleanup Current UI Bugs And Remove Prototype Clutter

User value:

- Zayn stops feeling like a prototype and becomes calmer to open.

Exact implementation goals:

- Fix visible layout bugs in Companion, Reader, PlaybackBar, drawers, and
  narrow-window behavior.
- Remove static random/test assistant content from normal UI paths.
- Replace messy empty states with intentional minimal states.
- Hide advanced diagnostics, benchmarks, cleanup buttons, and provider tests
  behind clearly labeled advanced sections.
- Preserve all real user data.

Likely frontend files:

- `apps/web/src/App.tsx`
- `apps/web/src/styles.css`
- `apps/web/src/components/Companion*.tsx`
- `apps/web/src/hooks/useCompanionContext.ts`
- `apps/web/src/components/Sidebar.tsx`
- `apps/web/src/components/AppSettingsModal.tsx`
- `apps/web/src/components/ReaderView.tsx`
- `apps/web/src/components/WorkspacePanel.tsx`

Likely backend files:

- Usually none.
- If static sample API response text is found: relevant route under
  `engine/api/routes/`.

Safety concerns:

- Do not delete runtime user data.
- Do not touch private files.
- Do not add permissions or dependencies.
- Do not change assistant/backend behavior except removing static placeholder
  text from normal paths.

Acceptance criteria:

- Zayn opens without random/test-like content in normal user surfaces.
- Companion stays inside the app viewport and does not cover important reader
  controls.
- Empty states are concise and intentional.
- Build passes.

Build/install command:

```bash
cd /Users/salim/kalam-reader/apps/web && npm run build
cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh
```

## Phase 1: Assistant-First Home / Command Center

User value:

- Zayn opens as a personal assistant, not only as a document library.

Exact implementation goals:

- Add a Home / Command Center as the default first surface.
- Include a central Ask Zayn input with non-executing or safe local behavior.
- Show calm cards for recent documents, active/recent projects, local tasks,
  current TTS/document state, and next safe actions.
- Reorganize the sidebar/navigation into Home, Reader, Projects,
  Notes/Obsidian, Tasks/Calendar, Settings.
- Keep existing Reader and Projects accessible.

Likely frontend files:

- `apps/web/src/App.tsx`
- `apps/web/src/components/Sidebar.tsx`
- new `apps/web/src/components/HomeCommandCenter.tsx`
- new `apps/web/src/components/AskZaynInput.tsx`
- `apps/web/src/components/ReaderView.tsx`
- `apps/web/src/components/ProjectWizard.tsx` or future project workspace split
- `apps/web/src/styles.css`
- `apps/web/src/types.ts`

Likely backend files:

- Optional read-only aggregation route later.
- For first pass, prefer existing APIs: documents, projects, tasks, settings,
  assistant status.

Safety concerns:

- Do not connect text commands to broad side effects in this phase.
- Avoid making Home show false context.
- Do not remove Reader/Projects functionality.

Acceptance criteria:

- Fresh app launch lands on Home / Command Center.
- User can still open Reader, import documents, open Projects, use Settings,
  and control playback.
- Ask Zayn input is visually central and honest about what is active.
- Build and install pass.

Build/install command:

```bash
cd /Users/salim/kalam-reader/apps/web && npm run build
cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh
```

## Phase 2: Text Command Assistant Connected To Safe Internal Actions

User value:

- The user can type natural commands and Zayn can route them to useful safe
  workflows.

Exact implementation goals:

- Add a text command router for read-only and low-risk internal actions.
- Create typed action preview cards.
- Support `settings.open`, `task.list`, `task.create` as a proposal,
  `document.explain_selection`, `document.read_aloud`,
  `project.summarize_state`, and `project.trace_term`.
- Show context snapshot before executing/routing.
- Route document/project questions through existing routes where safe.

Likely frontend files:

- `apps/web/src/components/HomeCommandCenter.tsx`
- `apps/web/src/components/AskZaynInput.tsx`
- `apps/web/src/components/Companion*.tsx`
- `apps/web/src/components/TaskComposerModal.tsx`
- `apps/web/src/components/ProjectWizard.tsx`
- `apps/web/src/components/KnowledgeWeaveModal.tsx`
- `apps/web/src/api/client.ts`
- `apps/web/src/types.ts`

Likely backend files:

- `engine/assistant/router.py`
- `engine/api/routes/actions.py`
- `engine/actions/registry.py`
- `engine/actions/schemas.py`
- `engine/api/routes/assistant.py`
- `engine/api/routes/projects.py`
- `engine/projects/tools.py`
- `engine/api/routes/tts.py`

Safety concerns:

- Model classification must not execute side effects.
- Task creation should be confirmable.
- Obsidian writes stay preview/apply.

Acceptance criteria:

- Text command creates visible intent/action cards.
- Read-only actions can execute without surprise.
- Writes require confirmation.
- Existing document/project chat still works.
- Frontend build and focused backend tests pass.

Build/install command:

```bash
cd /Users/salim/kalam-reader/apps/web && npm run build
cd /Users/salim/kalam-reader && pytest tests/test_settings_api.py tests/test_project_tools_api.py tests/test_project_chat_api.py
cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh
```

## Phase 3: Model Routing Cleanup With DeepSeek Pro/Flash Roles

User value:

- Zayn uses the right intelligence level without confusing settings.

Exact implementation goals:

- Define route roles: serious reasoning, fast routing, extraction, fallback.
- Map DeepSeek Pro to serious reasoning/planning/synthesis/project work.
- Map DeepSeek Flash to summarization/routing/extraction/simple actions.
- Show missing-key and unavailable-provider states clearly.
- Preserve deterministic fallback behavior where available.

Likely frontend files:

- `apps/web/src/components/AppSettingsModal.tsx`
- `apps/web/src/components/SettingsPanel.tsx`
- `apps/web/src/components/HomeCommandCenter.tsx`
- `apps/web/src/types.ts`
- `apps/web/src/api/client.ts`

Likely backend files:

- `engine/assistant/providers.py`
- `engine/assistant/router.py`
- `engine/settings/local_settings.py`
- `engine/api/routes/settings.py`
- `engine/knowledge_weaving/deepseek_client.py`
- `engine/projects/chat_service.py`

Safety concerns:

- Do not hardcode keys.
- Do not make DeepSeek mandatory for deterministic tools.
- Do not leak provider errors into messy user-facing copy.

Acceptance criteria:

- Settings explain Pro/Flash roles.
- Missing keys produce clean disabled/fallback UI.
- Project memory and Knowledge Weaving retain non-LLM fallback paths.
- Relevant tests pass.

Build/install command:

```bash
cd /Users/salim/kalam-reader/apps/web && npm run build
cd /Users/salim/kalam-reader && pytest tests/test_settings_api.py tests/test_project_memory_llm_refinement.py
cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh
```

## Phase 4: Microsoft TTS Provider Polish

User value:

- Zayn sounds like the intended assistant and read-aloud system.

Exact implementation goals:

- Make Microsoft TTS the primary configured voice path.
- Clarify provider status, voice choice, cache behavior, and diagnostics.
- Support clean selected-text/read-aloud affordances from Home/Reader/Companion.
- Keep playback predictable and interruptible.

Likely frontend files:

- `apps/web/src/components/PlaybackBar.tsx`
- `apps/web/src/components/AppSettingsModal.tsx`
- `apps/web/src/components/Companion*.tsx`
- `apps/web/src/components/ReaderView.tsx`
- `apps/web/src/usePlayback.ts`
- `apps/web/src/api/client.ts`

Likely backend files:

- `engine/api/routes/tts.py`
- `engine/tts/service.py`
- `engine/tts/azure_speech_service.py`
- `engine/tts/voice_profile.py`
- `engine/storage/audio_store.py`
- `engine/settings/local_settings.py`

Safety concerns:

- No auto-speaking by default unless explicitly enabled.
- No provider keys in code.
- Long text should be bounded/chunked.

Acceptance criteria:

- TTS status is clear.
- Missing key gracefully disables provider-specific voice.
- Selected text and segment read-aloud are predictable.
- Build and TTS-focused tests pass.

Build/install command:

```bash
cd /Users/salim/kalam-reader/apps/web && npm run build
cd /Users/salim/kalam-reader && pytest tests/test_settings_api.py
cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh
```

## Phase 5: Document Reader Integrated Into Assistant Workflows

User value:

- Reading, asking, explaining, note preview, and TTS feel like one workflow.

Exact implementation goals:

- Make selected passage, active segment, and active document first-class context
  for Ask Zayn.
- Let Home/Companion route explain/summarize/read actions into Reader.
- Keep Reader focused and uncluttered.
- Make document chat and assistant actions share the same context snapshot.

Likely frontend files:

- `apps/web/src/components/ReaderView.tsx`
- `apps/web/src/components/AssistantPanel.tsx`
- `apps/web/src/components/WorkspacePanel.tsx`
- `apps/web/src/components/HomeCommandCenter.tsx`
- `apps/web/src/components/Companion*.tsx`
- `apps/web/src/api/client.ts`
- `apps/web/src/types.ts`

Likely backend files:

- `engine/api/routes/assistant.py`
- `engine/assistant/context_builder.py`
- `engine/assistant/document_context.py`
- `engine/storage/conversation_store.py`
- `engine/api/routes/documents.py`

Safety concerns:

- Do not claim selection context after it changes; snapshot at submit.
- Do not write notes without preview/apply.

Acceptance criteria:

- Selected passage commands show the exact source text/label.
- Document ask still works.
- Reader remains usable with playback and panels.
- Build and document assistant tests pass.

Build/install command:

```bash
cd /Users/salim/kalam-reader/apps/web && npm run build
cd /Users/salim/kalam-reader && pytest tests/test_text_document_import_api.py tests/test_settings_api.py
cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh
```

## Phase 6: Project/Obsidian Workflows Integrated Into Assistant Workflows

User value:

- Zayn becomes a project-aware research assistant, not a separate project tool.

Exact implementation goals:

- Promote Projects from wizard/modal to a first-class workspace.
- Make active project context available outside `ProjectWizard.tsx`.
- Route Ask Zayn to project chat, summarize state, trace term, compare sources,
  create synthesis preview, and memory proposal workflows.
- Keep Knowledge Weaving destination preview explicit.

Likely frontend files:

- `apps/web/src/components/ProjectWizard.tsx`
- future `apps/web/src/components/ProjectsWorkspace.tsx`
- `apps/web/src/components/HomeCommandCenter.tsx`
- `apps/web/src/components/KnowledgeWeaveModal.tsx`
- `apps/web/src/components/Companion*.tsx`
- `apps/web/src/api/client.ts`
- `apps/web/src/types.ts`

Likely backend files:

- `engine/api/routes/projects.py`
- `engine/projects/chat_service.py`
- `engine/projects/tools.py`
- `engine/projects/context_engine.py`
- `engine/projects/context_pack.py`
- `engine/projects/map_service.py`
- `engine/projects/memory_store.py`
- `engine/knowledge_weaving/service.py`

Safety concerns:

- No silent Project Memory updates.
- No silent Obsidian writes.
- Project context packs are routing/compression, not evidence.

Acceptance criteria:

- Active project is clear in Home/Companion/Projects.
- Project actions show source/context trace.
- Synthesis/note creation remains preview/apply.
- Project tests pass.

Build/install command:

```bash
cd /Users/salim/kalam-reader/apps/web && npm run build
cd /Users/salim/kalam-reader && pytest tests/test_project_chat_api.py tests/test_project_tools_api.py tests/test_project_knowledge_weaving_destinations.py tests/test_project_memory_api.py
cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh
```

## Phase 7: Calendar/Tasks With Confirmation

User value:

- Zayn starts helping organize the day safely.

Exact implementation goals:

- Strengthen local task list/create/update workflows.
- Add natural-language task/event parsing.
- Add Calendar read day only after permission/status UI is clear.
- Add `calendar.create_event` confirmation card later.

Likely frontend files:

- `apps/web/src/components/HomeCommandCenter.tsx`
- `apps/web/src/components/TasksPanel.tsx`
- `apps/web/src/components/TaskComposerModal.tsx`
- `apps/web/src/components/AppSettingsModal.tsx`
- `apps/web/src/api/client.ts`
- `apps/web/src/types.ts`

Likely backend files:

- `engine/api/routes/actions.py`
- `engine/storage/task_store.py`
- `engine/api/routes/apple.py`
- `engine/integrations/apple/calendar.py`
- `engine/integrations/apple/reminders.py`
- `engine/assistant/briefing.py`

Safety concerns:

- Calendar data is private.
- External writes require confirmation.
- Parsed dates/times must show uncertainty.

Acceptance criteria:

- Local task actions work with confirmation where needed.
- Calendar status is visible before use.
- Event creation previews extracted details before writing.

Build/install command:

```bash
cd /Users/salim/kalam-reader/apps/web && npm run build
cd /Users/salim/kalam-reader && pytest tests/test_obsidian_tasks.py tests/test_briefing_api.py tests/test_settings_api.py
cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh
```

## Phase 8: Push-To-Talk Voice

User value:

- The user can talk to Zayn without always-on microphone behavior.

Exact implementation goals:

- Add in-app push-to-talk UI.
- Add transcription provider abstraction.
- Show recording state, transcript preview, provider, and failure states.
- Send finalized transcripts into the text command assistant.
- Play TTS responses only when requested or configured.

Likely frontend files:

- `apps/web/src/components/VoiceActionPanel.tsx` or Companion voice controls
- `apps/web/src/components/Companion*.tsx`
- `apps/web/src/hooks/usePushToTalk.ts`
- `apps/web/src/api/client.ts`
- `apps/web/src/types.ts`

Likely backend files:

- future `engine/api/routes/transcription.py`
- future `engine/transcription/service.py`
- future `engine/transcription/providers/*`
- `engine/api/routes/tts.py`
- `engine/tts/service.py`

Safety concerns:

- Requires microphone permission.
- No always-on recording.
- Transcript retention must be clear.

Acceptance criteria:

- Mic is only active during explicit push-to-talk.
- Transcript preview appears before command execution where appropriate.
- Missing provider settings fail gracefully.

Build/install command:

```bash
cd /Users/salim/kalam-reader/apps/web && npm run build
cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh
```

## Phase 9: YouTube/Search Learning Assistant

User value:

- Zayn can find and organize useful learning material for a project.

Exact implementation goals:

- Add user-initiated `youtube.search` / resource search action.
- Rank results and show why each is useful.
- Optionally summarize transcripts.
- Save selected resources into a project after confirmation.

Likely frontend files:

- `apps/web/src/components/HomeCommandCenter.tsx`
- future `apps/web/src/components/LearningSearchPanel.tsx`
- future `apps/web/src/components/SearchResultCards.tsx`
- `apps/web/src/components/ProjectWizard.tsx` or `ProjectsWorkspace.tsx`
- `apps/web/src/api/client.ts`
- `apps/web/src/types.ts`

Likely backend files:

- future `engine/research_web/`
- future `engine/api/routes/search.py`
- `engine/projects/service.py`
- `engine/projects/store.py`
- `engine/projects/tools.py`

Safety concerns:

- No random browsing.
- External results require source quality warnings.
- Transcript summaries should name source limits.

Acceptance criteria:

- Search happens only after explicit user request.
- Results can be reviewed before saving.
- Project source additions are visible.

Build/install command:

```bash
cd /Users/salim/kalam-reader/apps/web && npm run build
cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh
```

## Phase 10: Optional Wake Word / Clap

User value:

- Hands-free invocation for moments where it is genuinely useful.

Exact implementation goals:

- Evaluate local wake-word feasibility.
- Add a disabled-by-default settings surface.
- Add visible mic indicator and clear retention/provider copy.
- Consider clap detection only as an explicit experimental option.

Likely frontend files:

- `apps/web/src/components/AppSettingsModal.tsx`
- `apps/web/src/components/Companion*.tsx`
- future voice hooks/components

Likely backend files:

- future `engine/voice/`
- future local wake-word provider modules

Safety concerns:

- Requires microphone permission.
- Must not be built before push-to-talk proves useful.
- Must never record silently.

Acceptance criteria:

- Feature is opt-in.
- User can see when mic monitoring is active.
- No wake-word/clap code runs unless enabled.

Build/install command:

```bash
cd /Users/salim/kalam-reader/apps/web && npm run build
cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh
```

## Phase 11: Optional Advanced System Integrations

User value:

- Zayn can become a broader assistant while staying permissioned.

Exact implementation goals:

- Add external Mail/Notes reads only after Calendar safety patterns are proven.
- Add Zayn-window visual context before any full-screen capture.
- Add Claude Code prompt preparation before any spawning.
- Add controlled task spawning only with explicit confirmation and protected-file
  guardrails.

Likely frontend files:

- `apps/web/src/components/AppSettingsModal.tsx`
- `apps/web/src/components/HomeCommandCenter.tsx`
- future integration/action confirmation components

Likely backend files:

- `engine/api/routes/apple.py`
- future `engine/integrations/apple/mail.py`
- future `engine/integrations/apple/notes.py`
- future `engine/code_tasks/`
- future `engine/screen_context/`

Safety concerns:

- Extremely high privacy and mutation risk.
- No permission bypass.
- No shell execution without strong confirmation.
- No private file access unless explicitly included by the user.

Acceptance criteria:

- Every external integration is off by default.
- Every external read/write declares scope.
- Shell/developer actions begin with prompt preview, not execution.

Build/install command:

```bash
cd /Users/salim/kalam-reader/apps/web && npm run build
cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh
```
