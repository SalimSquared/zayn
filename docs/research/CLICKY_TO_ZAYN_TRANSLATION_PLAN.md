# Clicky To Zayn Translation Plan

This plan maps Clicky ideas into Zayn's actual architecture. It is intentionally
not a copy plan. Clicky is native Swift/AppKit plus a Cloudflare Worker; Zayn is
Tauri, React/TypeScript/Vite, and a local FastAPI engine.

## Current Zayn Anchors

Relevant Zayn surfaces and services today:

- `apps/web/src/App.tsx`: owns selected document, active segment, selected reader
  context, workspace drawer, command modal, and document ask handler.
- `apps/web/src/components/WorkspacePanel.tsx`: opens the current Zayn assistant drawer.
- `apps/web/src/components/AssistantPanel.tsx`: document chat, follow-ups,
  assistant TTS, actions, and Knowledge Weaving entry points.
- `apps/web/src/components/ReaderView.tsx`: reader selection source for passage context.
- `apps/web/src/components/KnowledgeWeaveModal.tsx`: preview/apply Obsidian note flow.
- `apps/web/src/components/CommandModal.tsx`: existing command-style UI surface.
- `apps/web/src/api/client.ts`: typed frontend API calls.
- `apps/web/src-tauri/src/main.rs`: current Tauri shell with backend launcher only.
- `apps/web/src-tauri/tauri.conf.json`: one main Zayn window today.
- `apps/web/src-tauri/capabilities/default.json`: core-only Tauri permissions today.
- `engine/api/routes/assistant.py`: `/documents/{document_id}/ask` route.
- `engine/api/routes/projects.py`: `/projects/{project_id}/ask` and project tools.
- `engine/projects/chat_service.py`: project-aware chat with context pack, source
  segments, project notes, and Working Memory.
- `engine/knowledge_weaving/service.py`: preview/apply destination resolution for
  source-local, project, and universal notes.
- `engine/api/routes/tts.py`: segment TTS and assistant message TTS.
- `engine/api/routes/actions.py`: local task/action proposal and confirmation flow.

## Translation Matrix

| Clicky feature | Zayn equivalent | Where it would live | Difficulty | Risks | Recommended approach |
| --- | --- | --- | --- | --- | --- |
| Menu bar companion panel | Zayn Companion Mode launcher and compact companion shell | `apps/web/src/components/CompanionMode.tsx`, mounted from `App.tsx`; later a Tauri companion window | Medium | Competes with existing workspace drawer; can feel like duplicate chat | Phase 1 should be UI shell only, using current document/project state and no new permissions. |
| Floating cursor overlay | Calm Zayn companion capsule/palette, optionally detachable | Start as React overlay inside main Zayn window; later Tauri window in `apps/web/src-tauri` | Medium to high | Always-on overlay may distract; native window behavior is platform-sensitive | Begin in-window. Add separate Tauri window only after the companion behavior is validated. |
| Full-screen pointer that flies to UI elements | Zayn UI spotlight/highlight system | React layer around known Zayn UI targets; optional `data-zayn-target` attributes | Medium | Coordinate-based pointing is brittle; external app pointing is privacy-sensitive | Use semantic target IDs inside Zayn, not screenshot coordinates, for early phases. |
| Push-to-talk `ctrl + option` | Zayn voice command mode | Frontend recorder hook, companion component, future Tauri/global shortcut command | Medium | Microphone permission trust; global shortcut requires more macOS permissions | Start with hold-to-talk button and maybe focused-window shortcut. Defer global hotkey. |
| `AVAudioEngine` microphone capture | Browser/Tauri audio recorder feeding FastAPI transcription | `apps/web/src/hooks/usePushToTalk.ts`, `apps/web/src/api/client.ts`, `engine/api/routes/transcription.py` | Medium | Cross-browser/Tauri audio format handling; latency | Use `MediaRecorder` first if adequate, then native plugin only if needed. |
| AssemblyAI streaming transcription | Zayn STT provider abstraction | `engine/transcription/service.py`, `engine/settings/local_settings.py`, `/transcription/*` routes | Medium to high | Cloud STT conflicts with local-first defaults | Provider abstraction from day one; prefer local/Apple-capable path as target, cloud optional. |
| OpenAI/Apple Speech fallback providers | Zayn transcription provider choices | Same backend STT abstraction | Medium | Provider drift; settings complexity | Document provider status in Settings before enabling broad voice features. |
| ScreenCaptureKit all-screen capture | Approved Zayn context capture | Internal selected passage, active segment, active document, active project, source notes, Project Map, context pack | Low to medium | Temptation to over-capture; screenshot privacy | Do not use external screen capture in phases 1-5. Use internal state as the context source. |
| Multi-monitor screenshot labeling | Optional screen-aware companion mode | Future Tauri/Rust plugin or native helper behind explicit permission | High | Screen Recording permission, unrelated private content | Phase 6 only, with visible capture indicator and "Zayn window only" default. |
| Claude vision response with `[POINT:x,y]` tag | Assistant response with structured UI action metadata | Backend response schema or frontend parser for `spotlight_target`, `note_action`, `tts_action` | Medium | String tags are brittle and can leak into user text | Use structured JSON/action metadata for Zayn-native commands. |
| Conversation history inside `CompanionManager` | Document/project conversations | Existing `conversation_store`, document conversations, project conversations | Low | Fragmented history between drawer and companion | Companion should write into the same conversation model, with `source: companion`. |
| Claude chat via Cloudflare Worker `/chat` | Existing assistant provider route | `engine/assistant/providers.py`, `engine/api/routes/assistant.py`, project chat service | Low | A second proxy path would fragment privacy/settings | Reuse FastAPI assistant provider stack; no Cloudflare Worker. |
| ElevenLabs `/tts` route | Existing Zayn TTS service | `engine/api/routes/tts.py`, `engine/tts/service.py`, frontend audio playback | Low to medium | Need non-message ad hoc TTS endpoint for selected text | Extend existing TTS service, do not add direct ElevenLabs dependency. |
| TTS response after every answer | Optional speak response | Companion UI + existing assistant message TTS | Low | Auto-speaking can be disruptive | Default to visible answer with one-click speak; allow "speak replies" setting later. |
| Transient cursor mode | Transient companion session | React state in companion shell; later Tauri window lifecycle | Medium | State bugs if it vanishes while request is pending | Shell should remain visible during listen/think/speak and collapse only after completion. |
| Permission dashboard | Companion readiness panel | Companion shell and Settings modal | Low | Too many permission prompts too early | Phase UI should show future capabilities as disabled until implemented. |
| Model picker Sonnet/Opus | Zayn provider/model settings | Existing assistant settings | Low | Duplicate model settings in companion | Companion should read global assistant status and not own a second model picker. |
| PostHog analytics | Zayn local activity log only | `engine/storage/activity_store.py`, activity routes | Low | External analytics conflicts with privacy posture | Do not add analytics. Record local activity only when useful. |
| Onboarding video/music | Zayn subtle first-run companion introduction | React UI, no media-heavy onboarding | Low | Feels unserious for research app | Use restrained empty state and capability hints. |
| Agent command actions | Zayn command router/action registry | `engine/api/routes/actions.py`, `engine.actions.registry`, frontend confirmation UI | Medium | Unsafe actions if auto-executed | Keep proposals confirmation-first. Companion can propose, not silently execute. |
| Save answer to notes | Knowledge Weaving action | `KnowledgeWeaveModal`, `engine/knowledge_weaving/service.py` | Low to medium | Silent Obsidian writes | Companion should open preview with destination and diff-like status before apply. |
| Ask about current project | Project companion question | `engine/projects/chat_service.py`, `/projects/{project_id}/ask`, future project UI state | Medium | Need reliable active project selection in main app | Use existing project chat route once active project is exposed in App state. |
| Ask about current PDF passage | Passage companion question | Existing `ReaderSelection` from `ReaderView`, `/documents/{document_id}/ask` | Low | Selection drift if user changes document mid-request | Snapshot selected context at submit time and display the captured source label. |
| Explain difficult paragraph | Companion quick action | Companion shell sends selected context + prompt to document ask | Low | Bad answers if no selection | Disable or reword action unless selected context or active segment exists. |
| Read selected text aloud | Zayn read-aloud action | Existing TTS service plus new selected-text/ad hoc TTS route if needed | Medium | Generating audio for arbitrary text needs cache hygiene | Add a bounded ad hoc TTS endpoint or reuse message TTS after creating an assistant response. |
| "Show me where setting/action lives" | Zayn internal spotlight | React target registry in settings/sidebar/workspace components | Medium | Needs consistent target IDs | Build semantic target registry before adding model-driven UI guidance. |

## Recommended Zayn Architecture

The Zayn-native companion should be layered:

1. React companion shell:
   - A compact floating panel/capsule mounted in `App.tsx`.
   - Reads selected document, active segment, selected reader context, active
     project, assistant status, and playback state.
   - Provides modes: ask, explain selection, project question, read aloud,
     save to note.

2. Frontend API client:
   - Reuses `askDocument`.
   - Reuses `sendProjectConversationMessage` or `/projects/{project_id}/ask`.
   - Adds future `transcribeAudio`, `generateAdHocTts`, and companion action APIs.

3. FastAPI companion routes:
   - Initially unnecessary for Phase 1 shell.
   - Later, add `engine/api/routes/companion.py` only if orchestration becomes
     too awkward in existing assistant/project routes.

4. Backend services:
   - Transcription: new `engine/transcription/` provider abstraction.
   - TTS: extend existing `engine/tts/`.
   - Commands/actions: reuse `engine/api/routes/actions.py` and action registry.
   - Notes: reuse Knowledge Weaving preview/apply.

5. Tauri:
   - Phase 1 can be purely web UI inside the main window.
   - Later, add a second companion window in `tauri.conf.json` or create it from Rust.
   - Add permissions only when each feature requires them.

## Privacy Translation

Clicky defaults to broad system context. Zayn should invert that:

- First context source: user selection and active document state.
- Second context source: active project, Project Map, context pack, source notes,
  Working Memory, and conversation memory.
- Third context source: explicit user-provided screenshot or Zayn-window capture.
- Last resort: external screen capture, off by default.

The companion should always show what context it is using: selected passage,
current document, current project, or explicit screenshot.

## Implementation Order

Recommended first implementation phase: Companion shell UI only.

Why:

- It needs no new macOS permissions.
- It can reuse existing document ask, selected context, TTS message playback, and
  Knowledge Weaving preview surfaces.
- It lets Zayn discover the right companion shape before adding microphone,
  global hotkeys, or screen capture.
- It avoids importing Clicky's cloud-first pipeline into a local-first app.

The first code phase should produce a companion that can open, show context,
accept typed questions, run current document/project asks, and hand off note
creation to preview/apply flows. Voice should come next.
