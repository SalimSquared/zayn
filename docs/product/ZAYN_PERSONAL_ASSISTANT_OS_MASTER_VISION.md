# Zayn Personal Assistant OS Master Vision

## 1. What Zayn Is Becoming

Zayn is becoming a local-first personal assistant operating system for Salim.
It should be the place where reading, thinking, planning, voice, research,
notes, tasks, and safe action happen in one coherent environment.

The target product combines:

- Voice assistant: talk to Zayn when the interaction benefits from speech.
- Document reader: import, parse, clean, navigate, highlight, and listen to
  PDFs and text sources.
- TTS/read-aloud: use a familiar Microsoft TTS voice as the main spoken layer.
- Project researcher: organize sources, active questions, Project Chat, Project
  Map, source roles, Project Memory, and synthesis work.
- Obsidian knowledge system: preview and apply durable notes into the vault with
  visible destinations and no silent writes.
- Calendar/task assistant: help plan the day, create tasks, and eventually
  create calendar events after confirmation.
- Learning/search assistant: search for useful videos, transcripts, articles,
  and learning resources only when asked.
- Safe action system: convert assistant intent into typed, reviewable actions
  with explicit permission boundaries.

The center of gravity should move from "a reader with helper panels" to "Ask
Zayn first; Zayn knows when to open the reader, project, note, task, or settings
surface."

## 2. What Zayn Is Not

Zayn is not:

- Just a PDF reader.
- Just a TTS app.
- Just an Obsidian plugin.
- Just a chatbot.
- A chaotic autonomous agent playground.
- A clone of Clicky or Jarvis.
- A NaturalReader clone with a chat drawer.
- A system that silently reads private apps, captures screens, updates memory,
  or writes notes without explicit user intent.

The references are useful because they show interaction patterns. Zayn should
take the good patterns and route them through its own strengths: local data,
source grounding, project memory, Obsidian preview/apply, and permissioned
actions.

## 3. Reference Extraction

| Reference app/system | Feature we like | Why we like it | What Zayn should do better | Whether to adopt/adapt/postpone/avoid |
| --- | --- | --- | --- | --- |
| Clicky | Small companion shell and fast summon feeling | Makes help feel close without opening a heavy workspace | Keep it inside Zayn first, anchored to document/project context rather than arbitrary screen capture | Adapt |
| Clicky | Push-to-talk interaction | Clear privacy boundary: the user knows when listening starts and stops | Start with in-app push-to-talk after text commands work; postpone global shortcuts | Adapt later |
| Clicky | Visible idle/listening/thinking/speaking states | Reduces uncertainty during AI/audio work | Use restrained Zayn states tied to typed events and actual context | Adopt |
| Clicky | Visual guidance/pointer | Assistant can show, not only tell | Use semantic in-app spotlights for Zayn UI targets; avoid external screen pointing early | Postpone external, adapt internal |
| Clicky | Screen-aware answers | Powerful for "what am I looking at?" questions | Prefer internal Zayn context: selection, active segment, active project, Project Map, Working Memory | Postpone |
| Jarvis | Voice-first loop | Shows how speech, LLM response, TTS, and action dispatch can feel continuous | Make the loop push-to-talk, context-disclosed, and permissioned | Adapt |
| Jarvis | WebSocket/event stream | Good for transcript, thinking, text, audio, and action progress | Use typed events with request IDs, scope, and safety metadata | Adapt later |
| Jarvis | Action registry | Turns conversation into useful work | Use typed proposals and confirmation gates, not model text tags that execute directly | Adapt |
| Jarvis | Calendar/tasks/system assistant direction | Moves beyond reading into life admin | Start with local tasks; add Calendar read/write only with explicit permission and confirmation | Adapt cautiously |
| Jarvis | Claude Code task spawning | Helpful as a future developer-assistant workflow | Generate reviewed prompts first; spawning must be optional, explicit, and strongly gated | Postpone |
| NaturalReader-style reader | Clear read-aloud, document listening, highlighting, OCR, reading filters | Makes dense documents easier to consume | Combine reading with source-grounded explanation, Project Chat, and note creation | Adopt and deepen |
| NaturalReader-style reader | Calm playback controls | TTS should stay easy and predictable | Keep Microsoft TTS as the main voice and expose provider fallback clearly | Adopt |
| Current Zayn project system | Project Chat, active questions, source roles, Project Map, context packs, Project Memory | This is Zayn's unique research operating layer | Move projects out of a modal/wizard feeling and into a first-class assistant workflow | Preserve and redesign |
| Current Zayn TTS/document system | Local parsing, filters, segments, PlaybackBar, assistant-message TTS | Already gives Zayn a serious reading foundation | Make Reader one assistant-invoked surface, not the whole first impression | Preserve and integrate |
| Current Zayn Obsidian system | Knowledge Weaving preview/apply and source/project/universal destinations | Keeps knowledge durable and inspectable | Make note proposals easy from Ask Zayn while keeping apply explicit | Preserve and foreground |

## 4. Core Product Pillars

### Assistant Core

The assistant is the front door. It receives typed commands first, later voice
commands, resolves context, routes intent, proposes actions, and keeps the user
oriented. It should know the current document, selected passage, active project,
active question, TTS state, and relevant local memory without pretending to know
context it does not have.

### Voice & TTS

Voice is an interaction layer, not the foundation of safety. Zayn should first
support text commands, then push-to-talk, then optional keyboard summon, then
later local wake-word or clap detection. Microsoft TTS should be the main voice
provider. Missing TTS keys should degrade into readable text and disabled audio
controls, not broken flows.

### Reading & Document Intelligence

Reader remains essential: import PDFs/text, parse, filter, segment, highlight,
listen, explain, summarize, and ask questions. The redesign should make Reader
feel like a capability Zayn opens when the task needs source attention.

### Projects & Research

Projects are where long-running research lives. Project Chat, Project Map,
source roles, active questions, context packs, project memory proposals, compare
sources, trace term, summarize state, and synthesis previews should become
assistant-addressable workflows.

### Obsidian Knowledge

Obsidian is the durable knowledge destination. Zayn should create previews for
source-local notes, project syntheses/questions/outputs, and universal knowledge
notes. Apply remains explicit. No silent Obsidian writes.

### Calendar/Tasks/Life Admin

Zayn should eventually help organize the day: create tasks, list tasks, parse
calendar requests, read the day, and create events only after confirmation. The
first life-admin surface should be local tasks and briefings; external Calendar
permissions come later.

### Search/Media Learning

Zayn should help find YouTube videos, transcripts, articles, and resources when
the user asks. It should rank sources by relevance, summarize transcripts when
available, and save useful resources into projects. It must never browse
randomly or harvest web/media context without intent.

### Safe Actions & Permissions

All assistant powers should be typed actions with safety classes, visible
payloads, and confirmation when they mutate data or touch external systems.
There should be no model-produced text tag that directly executes a side
effect.

### Local Data & Privacy

Zayn's runtime data lives locally under App Support. Project context packs are
local routing/compression artifacts, not evidence. Sensitive context use should
be visible. Microphone, screen capture, external app access, browser automation,
and developer/shell actions are off by default.

### Model Routing

DeepSeek Pro should handle serious reasoning, planning, synthesis, and complex
project work. DeepSeek Flash should handle summarization, routing, extraction,
and simple actions. If keys or providers are missing, Zayn should use
deterministic fallbacks where possible and clearly disable model-only features.

## 5. Assistant-First UI Redesign

### Target Surfaces

- Home / Command Center: the first screen, centered on Ask Zayn, current day,
  active projects, recent documents, tasks, and safe next actions.
- Ask Zayn: the primary assistant surface for typed commands, later voice, and
  action proposals.
- Reader: focused document reading, parsing, listening, explanations, and
  document-specific chat.
- Projects: first-class research workspaces, not only a wizard modal.
- Notes/Obsidian: previews, destinations, source packs, project notes, universal
  notes, and apply history.
- Tasks/Calendar: local tasks first, calendar/reminders later with permissions.
- Settings: provider, privacy, TTS, parsing, Obsidian, and advanced integrations.
- Companion overlay inside app: compact contextual helper that can appear on top
  of Reader/Projects without replacing the main Home.

### Current UI Reorganization

Current Zayn opens as a reader/library shell. The left rail holds import,
documents, settings, Morning Briefing, Command, Bookmarks, and Projects. The
reader is the main area. Zayn assistant chat appears as a workspace drawer.
Projects are surfaced through `ProjectWizard.tsx`, which now contains many
project workspace behaviors. TTS is a bottom `PlaybackBar`. Companion Shell is
an in-window companion surface.

The redesign should eventually reorganize this into:

1. Home as default route/surface:
   - Large Ask Zayn command input.
   - Current context cards: active document, active project, tasks, today's plan.
   - Recent work and suggested safe actions.

2. Sidebar as navigation, not the product center:
   - Home, Reader, Projects, Notes, Tasks, Settings.
   - Import PDF/Text remains available but not visually dominant.

3. Reader as a workspace:
   - Document controls, filters, playback, selection, and document assistant.
   - Companion can ask/explain/read/save from the current passage.

4. Projects as a workspace:
   - Project list, active project, sources, Project Chat, active question,
     Project Map, memory proposals, and tools.
   - Move away from a single all-in-one wizard/modal feel.

5. Ask Zayn as shared command layer:
   - Can route to document, project, note preview, task, calendar, settings, or
     TTS actions.
   - Always shows context before important actions.

6. Settings as grouped capability control:
   - Provider/model routing.
   - Voice/TTS.
   - Parsing/OCR.
   - Obsidian.
   - Permissions/integrations.
   - Advanced/dev-only diagnostics.

## 6. Voice System Design

### Phase A: Text Command Assistant

Build the assistant command loop with typed text first. It should resolve
context, classify intent, route safe internal actions, and show action preview
cards. This proves product behavior before microphone or streaming complexity.

### Phase B: Push-To-Talk

Add an in-app push-to-talk button. The mic is active only while the user holds
or toggles the control. Show recording state, transcript preview, provider, and
retention status. Do not use always-on listening.

### Phase C: Keyboard Shortcut Summon

Add an in-window shortcut first, then consider a Tauri/global shortcut only if
the permission story is clear. The shortcut should summon Ask Zayn or Companion,
not start listening silently.

### Phase D: Local Wake-Word

Optional later. Requires microphone permission and local processing design. It
should be disabled by default with a visible indicator when enabled.

### Phase E: Optional Clap Detection

Optional experimental mode after wake-word privacy is solved. Clap detection
still requires microphone permission and should never be built first.

## 7. Model Routing Design

| Role | Model/provider | Use cases | Fallback |
| --- | --- | --- | --- |
| Serious reasoning | DeepSeek Pro | Project synthesis, planning, complex explanations, comparing sources, resolving tensions, building research outputs | Show model unavailable; fall back to deterministic summaries where available |
| Fast routing/extraction | DeepSeek Flash | Intent classification, summaries, title extraction, action payload extraction, short helper replies | Deterministic keyword/router fallback |
| Voice output | Microsoft TTS | Assistant voice, selected text, document listening, spoken briefings | Text-only response, disabled speak controls, existing local/cache fallback if configured |
| Parsing/OCR | Local/advanced parser stack, optional cloud OCR | PDF/text ingestion, document cleanup, OCR | Local parsing and clear "add key" settings state |

Routing rules:

- Do not hardcode API keys.
- Provider settings live in local settings/environment.
- The UI should state when a route is unavailable because keys are missing.
- The assistant should not fail the whole workflow if a deterministic fallback
  can still produce useful output.
- High-confidence action payload extraction can use DeepSeek Flash, but action
  execution remains gated.

## 8. Action System Design

Zayn needs a safe typed action registry. Each action should define:

- action id
- display label
- input schema
- context requirements
- safety class
- confirmation requirement
- executor availability
- preview renderer
- rollback or undo guidance when applicable

Initial registry targets:

| Action | Safety class | Notes |
| --- | --- | --- |
| `calendar.create_event` | external app write | Extract event details, show confirmation, create only after approval |
| `calendar.read_day` | external app read | Requires Calendar permission and visible scope |
| `task.create` | internal Zayn write | Confirmation recommended until task extraction is trusted |
| `task.list` | read-only | Safe Home/Command Center action |
| `document.import` | internal Zayn write | User-selected file or pasted text only |
| `document.explain_selection` | read-only | Requires selected passage or active segment |
| `document.read_aloud` | read-only/internal audio generation | Uses TTS; no document mutation |
| `project.summarize_state` | read-only | Uses project context, Project Map, Working Memory |
| `project.trace_term` | read-only | Project tool, source-grounded |
| `project.create_synthesis_preview` | Obsidian preview/apply | Preview only until explicit apply |
| `obsidian.create_note_preview` | Obsidian preview/apply | No silent write |
| `youtube.search` | external web read | Only after user intent; no random browsing |
| `settings.open` | read-only UI action | Opens relevant settings section |
| `tts.speak` | read-only/internal audio generation | Speaks visible text or known selected source |

Safety classes:

- Read-only: reads local Zayn state or opens UI.
- Internal Zayn write: writes local Zayn app data such as task records.
- Obsidian preview/apply: creates a preview first; apply requires explicit user
  action.
- External app read: reads Calendar/Mail/Notes/browser/system data after
  permission.
- External app write: writes Calendar/reminders/notes/mail/browser state after
  confirmation.
- Shell/developer actions: prompt preparation first; execution only with strong
  approval.
- Forbidden: destructive shell commands, silent private file reads, silent
  screen capture, key exfiltration, permission bypass, or unreviewed writes.

## 9. Calendar/Task Assistant Design

Calendar and task workflows should feel helpful but never sneaky.

Expected flow:

1. User says or types: "Put dentist appointment tomorrow at 2 for an hour."
2. Zayn parses natural language into structured details:
   - title
   - date
   - start/end time
   - calendar
   - notes
   - reminders
   - uncertainty flags
3. Zayn shows an action card with extracted details.
4. User edits or confirms.
5. Zayn creates the event only after confirmation.
6. Zayn reports success/failure and records local task context where useful.

Local tasks should come first because they do not require external app
permissions. Calendar read/write comes later, with settings showing permission
status and exact capability.

## 10. YouTube/Search Learning Assistant Design

Zayn should search only when the user asks. It should not randomly browse or
auto-ingest media.

Expected flow:

1. User asks for learning material on a topic.
2. Zayn clarifies scope if needed: beginner/advanced, duration, language,
   project relevance.
3. Zayn searches YouTube/web through an approved provider or visible browser
   integration.
4. Zayn ranks results by relevance, source quality, duration, transcript
   availability, and project fit.
5. Zayn optionally summarizes transcripts.
6. User chooses resources to save into a project.
7. Zayn creates project resource previews or source records after confirmation.

This should integrate with Projects, not become a separate random search tab.

## 11. Redesign Roadmap

### Phase 0: Cleanup Current UI Bugs And Remove Prototype Clutter

Fix visual bugs, remove random/test-like content from normal user paths, hide
diagnostic controls behind advanced/dev-only areas, and make empty states calm.

### Phase 1: Assistant-First Home/Command Center Redesign

Make Zayn open into a clean Home surface centered on Ask Zayn, recent context,
active projects, documents, tasks, and next actions. Keep Reader and Projects
available but no longer make the reader the first impression.

### Phase 2: Text Command Assistant Connected To Safe Internal Actions

Route typed commands to safe read-only/internal actions: open settings, explain
selection, ask document, list tasks, create task proposal, summarize project
state, trace term, and TTS speak proposals.

### Phase 3: Model Routing Cleanup With DeepSeek Pro/Flash Roles

Separate serious reasoning and fast routing/extraction. Make missing-key
fallbacks visible. Avoid confusing provider/model settings.

### Phase 4: Microsoft TTS Provider Polish

Make Microsoft TTS the main voice experience: predictable voice selection,
status, diagnostics, cache behavior, selected text read-aloud, and clean
fallbacks.

### Phase 5: Document Reader Integrated Into Assistant Workflows

Reader becomes a workspace opened by assistant intent. Selection, active
segment, filters, explain, summarize, and read-aloud become unified command
actions.

### Phase 6: Project/Obsidian Workflows Integrated Into Assistant Workflows

Projects become first-class. Ask Zayn can route to Project Chat, Project Map,
memory proposals, source roles, note previews, synthesis previews, and
Knowledge Weaving with explicit destinations.

### Phase 7: Calendar/Tasks With Confirmation

Ship local tasks and optional Calendar read/create behind permissions and
confirmation cards.

### Phase 8: Push-To-Talk Voice

Add in-app push-to-talk, transcription, transcript preview, response state, and
TTS playback. No always-on microphone.

### Phase 9: YouTube/Search Learning Assistant

Add user-initiated search, ranked results, transcript summaries, and save-to-
project previews.

### Phase 10: Optional Wake Word/Clap

Explore local wake-word and optional clap detection only after mic permission,
indicator, and local processing are well designed.

### Phase 11: Optional Advanced System Integrations

External app reads/writes, screen context, browser automation, and Claude Code
spawning remain optional advanced integrations with strong safety gates.

## 12. What To Remove Or Simplify

Current surfaces/settings that need simplification:

- Reader-first app opening: redesign around Home / Command Center.
- ProjectWizard as a giant modal/workspace: split into Projects workspace,
  project creation, source management, Project Chat, memory, map, and tools.
- Multiple assistant entry points: unify Command, Workspace drawer, Companion,
  Morning Briefing, and project chat under Ask Zayn routing while preserving
  specialized surfaces.
- Prototype/test content in user-facing assistant/settings paths: remove from
  normal flows or hide behind clear advanced/dev-only diagnostics.
- Settings density: group into Provider/Models, Voice/TTS, Parsing/OCR,
  Obsidian, Privacy/Permissions, Advanced.
- Disabled future companion actions: keep them restrained and clearly marked,
  or hide them until they connect to real safe workflows.
- OCR/provider choices in the rail: keep import simple and move detailed parser
  configuration to Settings unless the user needs it during import.
- Raw diagnostics/benchmark text: keep accessible, but not as a normal product
  surface.
- Obsidian cleanup/dev operations: require explicit advanced affordance and
  clear copy.

Postpone:

- Always-on microphone.
- Global overlay.
- External screen capture.
- Mail/Calendar/Notes broad access.
- Browser automation.
- Claude Code spawning.
- Silent memory extraction.
- Any action that writes outside Zayn/Obsidian without confirmation.
