# Zayn Reference Maximization Master Plan

## Purpose

This plan explains how Zayn should maximize Clicky and Jarvis as reference
systems without merging them into Zayn or copying license-restricted code.

Clicky and Jarvis are useful because they show two missing feelings:

- Clicky shows how an assistant can feel close at hand.
- Jarvis shows how voice, events, TTS, actions, and long-running work can be
  orchestrated.

Zayn should not become either product. Zayn's durable advantage is a local-first,
Obsidian-native research and study operating system grounded in documents,
projects, source packs, Project Chat, Working Memory, Project Map, Knowledge
Weaving, and TTS/read-aloud.

## What Clicky Contributes

Clicky's strongest contribution is not its exact Swift/AppKit implementation.
Its useful product lesson is that an assistant can live as a small, immediate
companion rather than only as a large chat drawer.

Best ideas to adapt:

- Companion shell: a compact assistant surface that can be opened near the
  reading or project workflow.
- Floating/minimal UI: an optional shell that does not replace the main Zayn
  workspace.
- Push-to-talk feel: explicit user gesture, visible recording state, and no
  ambiguity about microphone use.
- Visible states: idle, listening, thinking, speaking, and action-pending states
  should be obvious at a glance.
- Contextual assistant: answers should come from the selected passage, active
  document, active project, source roles, Project Map, and Working Memory before
  any screen capture is considered.
- Visual guidance: a future internal spotlight system can highlight known Zayn
  UI targets by semantic IDs.
- Lightweight command surface: the companion can expose "explain", "ask
  project", "read aloud", "save to Obsidian preview", and "open in full chat"
  without burying the user in a drawer.

What to avoid from Clicky:

- Do not make all-screen capture the default context source.
- Do not add global hotkeys before in-app controls are useful.
- Do not copy the native overlay architecture into Tauri/React.
- Do not add a mandatory remote worker/proxy path.
- Do not make the companion visually playful in a way that weakens Zayn's
  serious research tone.

## What Jarvis Contributes

Jarvis contributes a voice/action architecture. It shows how transcripts,
assistant responses, TTS playback, memory, task dispatch, external integrations,
and Claude Code tasks can be tied together.

Best ideas to adapt:

- Voice-first loop: spoken input can sit over the same document/project context
  used by typed Zayn conversations.
- WebSocket/event stream architecture: long-running voice, TTS, action, and
  progress states need typed events rather than one blocking request.
- TTS response playback: spoken replies and selected-text read-aloud should use
  Zayn's existing TTS service and cache discipline.
- Action registry: natural language should produce typed action proposals, not
  raw side effects.
- Memory/actions: memory updates and task creation should remain inspectable and
  confirmable.
- Apple app integrations: Calendar, Mail, and Notes ideas are useful as
  permissioned, visible, optional integrations.
- Claude Code task spawning: high value only after Zayn can first prepare a
  safe prompt preview from project context.
- Planning/task assistant: day/project planning should build on Zayn tasks,
  Activity History, Project Memory, and optional Calendar context.

What to avoid from Jarvis:

- Do not use continuous listening as the default.
- Do not execute model-produced text tags.
- Do not silently extract or store memories.
- Do not read Mail, Calendar, Notes, screenshots, or screens without visible
  permission and a current user action.
- Do not spawn Claude Code, run shell commands, or skip permissions without
  strong explicit confirmation.
- Do not copy Jarvis code or prompts into Zayn.

## What Zayn Already Has That Is More Important

Zayn should not become a clone because its core already points somewhere more
valuable:

- Document intelligence: Zayn imports, parses, filters, sections, audits, and
  reads documents. Companion and voice should amplify that workflow.
- Source grounding: answers should name and use source context rather than
  behave like a generic system assistant.
- Project Chat: project questions already route through project instructions,
  context packs, source segments, relevant notes, and Working Memory.
- Obsidian integration: Zayn's note destination of record is the Obsidian vault,
  not Apple Notes or an internal throwaway database.
- Project memory: memory is project-scoped, proposal-based, and reviewable.
- Working Memory: accepted project memory mirrors into visible Obsidian context.
- Project Map: Zayn can summarize the project structure and use it as navigation
  and reasoning context.
- Knowledge Weaving: note creation already has preview/apply behavior,
  destination routing, links, missing-note plans, and project-aware destinations.
- TTS/read-aloud: Zayn already has segment and assistant-message TTS routes,
  cache storage, diagnostics, and playback controls.
- Local-first app data: runtime data belongs under
  `~/Library/Application Support/com.zayn/data`, not remote services or
  reference repo folders.

## Unified Zayn Vision

Zayn should become:

> A local-first, Obsidian-native research and study operating system with
> optional companion mode, voice interaction, safe actions, TTS/read-aloud, and
> project-aware intelligence.

This means:

- Companion Mode is the fast surface.
- Project Chat remains the deep project conversation surface.
- The existing assistant drawer remains the deeper document workspace.
- Voice becomes an input and playback mode, not a reason to bypass safety.
- Actions are proposed, previewed, confirmed, logged, and reversible where
  possible.
- Obsidian writes stay preview-first and apply-only.
- External app integrations remain optional, permissioned, and visible.

## Adoption Matrix

| Reference feature | Source app | Value to Zayn | Zayn-native equivalent | Where it lives in the codebase | Difficulty | Risk | Priority | Recommendation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Companion shell | Clicky | Fast nearby assistant surface | In-app CompanionShell mounted from App | `apps/web/src/components/CompanionShell.tsx`, `apps/web/src/App.tsx` | Medium | Duplicate drawer UX | High | Adapt |
| Push-to-talk | Clicky, Jarvis | Explicit voice input without always-on mic | Hold-to-talk button, later scoped shortcut | `apps/web/src/components/CompanionVoiceButton.tsx`, future `engine/transcription/` | Medium | Mic trust, provider privacy | Medium | Adapt |
| Visible idle/listening/thinking/speaking states | Clicky, Jarvis | User trust and responsiveness | CompanionStateIndicator and event state store | `apps/web/src/components/CompanionStateIndicator.tsx` | Low | State drift | High | Adopt |
| WebSocket voice events | Jarvis | Streaming transcripts, text, TTS, actions | Typed companion/voice event protocol | future `engine/api/routes/voice.py`, `apps/web/src/api/voiceSocket.ts` | Medium | Side effects over events | Medium | Adapt |
| TTS response playback | Clicky, Jarvis | Spoken study assistant | Reuse existing TTS routes and PlaybackBar patterns | `engine/api/routes/tts.py`, `engine/tts/service.py`, `apps/web/src/components/PlaybackBar.tsx` | Low | Auto-speech disruption | High | Adopt |
| Action registry | Jarvis | Converts intent into useful work | Typed action definitions with safety levels | `engine/actions/registry.py`, `engine/api/routes/actions.py` | Medium | Unsafe execution | High | Adapt |
| Obsidian preview/apply actions | Zayn plus Clicky/Jarvis inspiration | Turns answers into durable notes safely | Companion action opens KnowledgeWeaveModal | `apps/web/src/components/KnowledgeWeaveModal.tsx`, `engine/knowledge_weaving/service.py` | Low | Silent writes if bypassed | High | Adopt |
| Project-aware assistant | Zayn plus Jarvis orchestration | Answers from project context | Companion routes to Project Chat | `engine/api/routes/projects.py`, `engine/projects/chat_service.py`, `ProjectWizard.tsx` | Medium | Active project ambiguity | High | Adopt |
| Document-aware assistant | Zayn plus Clicky immediacy | Fast passage/document questions | Companion routes to document ask | `engine/api/routes/assistant.py`, `AssistantPanel.tsx`, `ReaderView.tsx` | Low | Selection drift | High | Adopt |
| Visual UI guidance | Clicky | Helps user find settings/actions | Semantic spotlight IDs inside Zayn | future `ZaynSpotlight.tsx`, `data-zayn-target` attributes | Medium | Brittle target registry | Medium | Adapt |
| Screen capture | Clicky, Jarvis | Can answer "what am I looking at?" | Optional explicit Zayn-window capture first | future Tauri/native helper | High | Private screen exposure | Low | Postpone |
| Global hotkeys | Clicky | Fast summon and voice gesture | Later Tauri/global shortcut after in-app shell | `apps/web/src-tauri/`, Tauri capabilities | Medium | Accessibility permissions | Low | Postpone |
| Apple Calendar | Jarvis | Planning context | Permissioned read-only summary first | `engine/api/routes/apple.py`, settings UI | Medium | Private schedule data | Low | Adapt later |
| Apple Mail | Jarvis | Personal assistant context | Permissioned read-only summaries/search only | future `engine/integrations/apple/mail.py` | High | Very private content | Low | Postpone |
| Apple Notes | Jarvis | External note access | Prefer Obsidian; optional read/create later | future Apple route, Knowledge Weaving remains primary | Medium | Fragmented notes, private reads | Low | Mostly avoid/postpone |
| Claude Code spawning | Jarvis | Can turn project intent into code work | Prompt preparation first, controlled spawn much later | future `engine/code_tasks/`, project tools | High | Shell/file mutation | Low | Postpone |
| Browser automation | Jarvis | Visible web research | Approved-source research/report preview first | future `engine/research_web/` | High | Scraping, accuracy, unwanted browsing | Low | Postpone |
| Always-on microphone | Jarvis | Ambient voice | None by default | Not applicable | Medium | Privacy and trust failure | None | Avoid |
| Silent memory extraction | Jarvis | Continuity | Project memory proposals only | `engine/projects/memory_store.py`, `Working Memory.md` | Low | Hidden memory writes | None | Avoid |

## Recommended Strategy

1. Build the in-app companion shell first.
2. Route typed companion questions into existing document/project flows.
3. Add action proposal cards for safe internal Zayn actions.
4. Add companion-driven Obsidian previews by reusing Knowledge Weaving.
5. Integrate existing TTS/read-aloud controls.
6. Add push-to-talk only after the shell proves useful.
7. Add WebSocket streaming only when event latency and long-running actions
   justify it.
8. Treat Apple integrations, Claude Code spawning, screen capture, browser
   automation, and global overlay behavior as separate opt-in projects.

## Non-Negotiables

- No implementation code should be copied from `_reference/clicky` or
  `_reference/jarvis`.
- `_reference/` stays ignored.
- No API keys are hardcoded.
- No external dependencies from reference repos are installed into Zayn.
- No silent Obsidian writes.
- No silent memory updates.
- No always-on microphone.
- No global overlay or screen capture without separate approval.
- No Claude Code spawning without a separate safety design and explicit user
  confirmation.
