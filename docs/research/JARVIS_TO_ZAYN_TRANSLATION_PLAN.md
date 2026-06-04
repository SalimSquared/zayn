# Jarvis To Zayn Translation Plan

This plan maps Jarvis ideas into Zayn's actual architecture. It is not a merge
plan. Jarvis stays in `_reference/jarvis`; Zayn should implement only
Zayn-native, safety-first versions after approval.

## Current Zayn Anchors

Relevant Zayn homes today:

- `apps/web/src/components/AssistantPanel.tsx`: document chat, assistant
  replies, actions, and Knowledge Weaving entry points.
- `apps/web/src/components/ReaderView.tsx`: selected passage and active segment
  context.
- `apps/web/src/components/PlaybackBar.tsx`: read-aloud playback surface.
- `apps/web/src/components/KnowledgeWeaveModal.tsx`: Obsidian preview/apply.
- `apps/web/src/components/CommandModal.tsx`: command-oriented UI surface.
- `apps/web/src/components/WorkspacePanel.tsx`: deeper assistant/workspace UI.
- `apps/web/src/components/ProjectWizard.tsx`: project creation/intake surface.
- `apps/web/src/api/client.ts`: typed frontend API access.
- `engine/api/routes/assistant.py`: document assistant route.
- `engine/api/routes/projects.py`: project chat and project tools.
- `engine/api/routes/tts.py`: segment and assistant-message TTS.
- `engine/api/routes/actions.py`: existing local action proposal/confirmation.
- `engine/api/routes/apple.py`: existing Apple integration route family.
- `engine/projects/chat_service.py`: project-aware chat.
- `engine/projects/context_engine.py`: project context selection.
- `engine/projects/context_pack.py`: compact project routing/context artifact.
- `engine/projects/memory_store.py`: proposal-based project memory.
- `engine/projects/map_service.py`: Project Map.
- `engine/knowledge_weaving/service.py`: safe note preview/apply.
- `engine/tts/service.py`: TTS provider abstraction and local audio generation.
- `engine/assistant/router.py`: lightweight intent/context router.

## Translation Matrix

| Jarvis feature | What it does in Jarvis | Why it is useful | Zayn-native equivalent | Where it would live in Zayn | Difficulty | Privacy/security concerns | Recommendation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Voice-first assistant loop | Continuous browser speech recognition sends final transcripts to FastAPI; backend replies with TTS audio. | Lets the user interact without breaking flow. | Push-to-talk or explicit wake voice layer over current document/project context. | `apps/web/src/components/VoiceActionPanel.tsx`, future `engine/api/routes/voice.py`. | Medium | Microphone trust, transcript retention, provider choice. | Adapt. |
| WebSocket audio/message streaming | `/ws/voice` exchanges transcript, status, text, audio, and task messages. | Low-latency state updates and asynchronous work notifications. | Typed event protocol with request IDs, context scope, action safety, text deltas, and audio chunks. | `engine/api/routes/voice.py`, `apps/web/src/api/voiceSocket.ts`. | Medium | Events can trigger side effects if not gated. | Adapt with stronger typing. |
| TTS response system | Fish Audio TTS returns MP3 bytes over WebSocket. | Spoken responses make the assistant feel present. | Reuse Zayn TTS service for assistant response playback and selected text read-aloud. | `engine/api/routes/tts.py`, `engine/tts/service.py`, `PlaybackBar.tsx`. | Low to medium | Auto-speaking may be disruptive; provider keys. | Adopt via existing TTS. |
| Audio-reactive visual orb | Three.js orb changes state and reacts to AudioContext analyser data. | Clear, delightful feedback for listen/think/speak. | A restrained Zayn voice indicator or companion pulse tied to event state and playback. | New React component inside main app; future companion window. | Low to medium | Visual gimmick can distract from study. | Adapt quietly. |
| Action registry | Fast keyword routes plus LLM text tags execute actions. | Turns chat into useful action. | Typed action proposal registry with safety levels and confirmation gates. | `engine/api/routes/actions.py`, future `engine/actions/registry.py`. | Medium | Model text should not directly execute side effects. | Adapt, not copy. |
| Claude Code task spawning | Opens Terminal or runs `claude -p`, sometimes with skipped permissions. | Converts voice requests into long-running software work. | Generate a reviewed Claude Code prompt first; optional controlled spawn later. | Prompt prep in `engine/projects/tools.py` or new `engine/code_tasks/`. | High | Shell access, repo mutation, permission skipping, private files. | Postpone; spawn only after strong confirmation. |
| Browser automation | Playwright searches, visits, extracts, screenshots, and researches. | Visible web research automation. | Zayn project research report generation from approved sources first; browser automation later. | `engine/projects/tools.py`, future `engine/research_web/`. | High | Web data accuracy, scraping, privacy, unwanted browsing. | Postpone. |
| Apple Calendar integration | Reads today's events through AppleScript. | Day planning and context. | Permissioned read-only Calendar summary for planning inside Zayn. | `engine/api/routes/apple.py`, assistant router planning context. | Medium | Calendar contains private data. | Adapt with explicit permission. |
| Apple Mail read-only integration | Reads unread counts, recent messages, search, and message bodies. | Personal assistant awareness. | Read-only Mail summary/search, off by default, with clear permission and no body read unless requested. | `engine/api/routes/apple.py`, future settings permission panel. | Medium to high | Extremely private content. | Postpone; adapt cautiously. |
| Apple Notes integration | Reads/searches notes and creates new Apple Notes. | Voice note capture and retrieval. | Prefer Obsidian preview/apply; Apple Notes read/create only as optional external integration. | `engine/api/routes/apple.py`, Knowledge Weaving for Obsidian. | Medium | External writes and private note reads. | Mostly postpone; use Obsidian first. |
| Memory system | Global SQLite memories, tasks, notes, FTS, silent extraction. | Continuity across sessions. | Project Memory proposals, Working Memory, personal context, conversation memory. | `engine/projects/memory_store.py`, `engine/assistant/memory.py`. | Low to medium | Silent memory writes are unsafe. | Adapt search concept; avoid silent updates. |
| Planning/day assistant | Combines calendar, tasks, priorities, and notes conversationally. | Helps organize work. | Zayn day/project planning using local tasks, Activity History, Project Memory, optional Calendar. | `engine/assistant/briefing.py`, `engine/api/routes/briefing.py`, actions routes. | Medium | External calendar scope, task writes. | Adopt inside Zayn first. |
| Reminders/tasks | Creates internal SQLite tasks from action tags. | Converts speech into follow-up work. | Zayn local tasks/actions with proposal and confirmation. | `engine/api/routes/actions.py`, `TasksPanel.tsx`, `TaskComposerModal.tsx`. | Low | Silent task creation can clutter workspace. | Adopt with confirmation. |
| Screen/app context | Lists windows and can screenshot for Claude vision. | Lets assistant answer "what am I looking at?" | Internal Zayn context first; optional Zayn-window context; external screen only later. | React context snapshot; future Tauri/native capture. | High | Screen Recording permission, accidental private capture. | Postpone external capture. |
| Work mode / persistent Claude Code sessions | Maintains project-bound `claude -p --continue` sessions. | Voice control over long-running development. | Zayn "prepare handoff" mode: package project state into a prompt; controlled session later. | `engine/projects/tools.py`, future `engine/code_tasks/session_store.py`. | High | Persistent shell sessions can mutate files. | Postpone. |
| Research report generation | Uses Opus/Claude Code/browser and writes HTML reports. | Produces artifacts instead of only chat. | Project synthesis and research report previews grounded in project sources. | `engine/projects/tools.py`, `engine/projects/obsidian_project_writer.py`. | Medium | Web source quality and file writes. | Adapt using preview/apply. |
| Natural-language command router | Fast keyword detector plus LLM action tags. | Keeps obvious commands low-latency. | Extend Zayn assistant router to emit typed intents and proposed actions. | `engine/assistant/router.py`, future action registry. | Medium | Misrouting can cause wrong side effects. | Adapt with trace and confirmation. |

## Recommended Translation Principles

1. Internal Zayn context beats screen capture.
2. Preview/apply beats silent writes.
3. Action proposals beat model-produced execution tags.
4. Push-to-talk beats always-on listening.
5. Prompt preparation beats automatic Claude Code spawning.
6. Read-only external app access comes before write access.
7. Zayn runtime data stays in App Support.
8. Obsidian remains the note destination of record.

## First Implementation Slice After Approval

Recommended first implementation phase: Phase 2, a voice UI shell without
backend actions.

That phase should:

- add a compact in-app voice/companion panel
- show current context: document, selected passage, active project, source
- show listen/thinking/speaking/action states
- allow typed mock commands or non-recording placeholders
- connect to no external apps
- perform no writes
- use no microphone until the UI and privacy model feel right

The first backend-heavy phase should come later: push-to-talk transcription,
then WebSocket assistant response, then TTS playback, then action proposals.
