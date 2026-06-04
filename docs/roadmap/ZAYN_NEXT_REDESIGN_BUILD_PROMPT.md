# Zayn Next Redesign Build Prompt

## Recommended Mission

Implement Phase 0/1 of the assistant-first redesign:

Clean up the current UI, remove prototype clutter from normal user paths, and
make Zayn open into a calm Home / Command Center centered on Ask Zayn. Keep the
existing Reader, Projects, TTS, Settings, Bookmarks, and assistant workflows
available, but reorganize the first impression around Zayn as a personal
assistant.

## Why This Comes First

The next build should establish the product center before adding more powers.
Zayn already has serious backend capability: documents, TTS, Project Chat,
Project Map, Project Memory, Knowledge Weaving, tasks, actions, Apple route
stubs, and settings. The confusing part is not lack of features; it is that the
app still opens like a reader/library with several assistant surfaces attached.

The Home / Command Center should make the intended product legible:

- "Ask Zayn" is the primary interaction.
- Reader and Projects are workspaces Zayn can route into.
- Notes, tasks, TTS, and settings are assistant capabilities, not scattered
  prototype panels.
- Future high-permission features remain visibly unavailable, not half-present.

## Scope

Build:

- A default Home / Command Center surface.
- A central Ask Zayn input with safe placeholder/mock behavior or very limited
  existing safe routing only.
- Clean cards for:
  - active or recent document
  - active or recent project
  - local tasks / day focus
  - read-aloud status
  - Obsidian/notes status
  - safe next actions
- Sidebar/navigation labels oriented around:
  - Home
  - Reader
  - Projects
  - Notes
  - Tasks
  - Settings
- Clean empty states for no document, no project, no task, missing provider key,
  and unavailable TTS/LLM.
- Hide or move prototype-like diagnostics and test controls behind Advanced.
- Preserve the existing Companion Shell as an in-app helper, but keep it
  secondary to Home.

Do not build:

- Microphone.
- WebSocket/event streaming.
- Global overlay.
- Screen capture.
- Browser automation.
- Mail/Calendar/Notes reads or writes.
- Claude Code spawning.
- Real Obsidian writes beyond existing preview/apply flows.
- New model routing behavior unless needed for clean status display.
- A large backend command router.

## Exact Acceptance Criteria

- Running Zayn opens to Home / Command Center by default.
- The old Reader remains accessible and still supports import, selection,
  filters, playback, assistant drawer, and document tools.
- Projects remain accessible and current project workflows are not broken.
- Ask Zayn is present and visually central, but does not pretend to execute
  unavailable actions.
- Random/test-like assistant content is not shown in normal user paths.
- Empty states feel intentional and minimal.
- Settings have a clearer split between everyday configuration and advanced
  diagnostics.
- No new macOS permissions are added.
- No new dependencies are added unless explicitly approved.
- `academicstudy.md`, `deeplearning.md`, `obsidianmission.md`, and
  `/Users/salim/Zayn Vault/working_with_salim.md` are untouched.
- Frontend build passes.
- Install script updates `/Applications/Zayn.app` successfully.

## Likely Files

Frontend:

- `apps/web/src/App.tsx`
- `apps/web/src/styles.css`
- `apps/web/src/components/Sidebar.tsx`
- new `apps/web/src/components/HomeCommandCenter.tsx`
- new `apps/web/src/components/AskZaynInput.tsx`
- `apps/web/src/components/CompanionShell.tsx`
- `apps/web/src/components/AppSettingsModal.tsx`
- `apps/web/src/components/ReaderView.tsx`
- `apps/web/src/components/WorkspacePanel.tsx`
- `apps/web/src/components/ProjectWizard.tsx`
- `apps/web/src/components/PlaybackBar.tsx`
- `apps/web/src/types.ts`
- `apps/web/src/api/client.ts`

Backend:

- Probably none for the first pass.
- Only inspect backend if a user-facing placeholder/test response is static in
  an API route.

Docs/tests:

- Update the roadmap or product doc only if the implementation reveals a
  changed decision.

## Suggested Build Prompt

Use this as the next coding mission:

```text
You are working on /Users/salim/kalam-reader.

Implement Phase 0/1 of the assistant-first redesign only.

Before edits:
- run git status --short
- create a patch backup with git diff > zayn_before_assistant_first_home.patch
- do not reset/discard
- do not commit
- do not touch academicstudy.md, deeplearning.md, obsidianmission.md, or /Users/salim/Zayn Vault/working_with_salim.md

Mission:
- Make Zayn open into a clean Home / Command Center centered on Ask Zayn.
- Keep Reader, Projects, Notes/Obsidian, Tasks, Settings, Companion, and TTS available.
- Remove or hide prototype/test-like content from normal user paths.
- Improve empty states and navigation clarity.
- Do not add backend routes unless absolutely necessary to remove static placeholder/test content.
- Do not add microphone, WebSocket, global overlay, screen capture, Calendar/Mail/Notes, browser automation, Claude Code behavior, or real Obsidian writes.
- Do not add dependencies.

Build:
- cd apps/web && npm run build
- cd /Users/salim/kalam-reader && bash scripts/build_and_install_zayn.sh

Final report:
- git status summary
- patch backup path
- files changed
- Home/Command Center behavior
- what was preserved
- what was intentionally not implemented
- build/install result
```

## Rollback Plan

- Use the patch backup created before the coding mission to inspect or reverse
  the redesign changes if needed.
- Because this phase should be mostly frontend-only, rollback should be limited
  to the changed React/CSS files.
- Do not delete runtime app data.
- Do not overwrite `/Applications/Zayn.app` manually; use the existing install
  script after restoring the desired working tree.

## What Should Wait

The following should wait until Home / Command Center feels right:

- Real command router expansion.
- Push-to-talk.
- WebSocket event protocol.
- Wake-word or clap detection.
- Calendar event creation.
- YouTube/search assistant.
- Browser automation.
- External screen capture.
- Claude Code prompt execution or spawning.
- Advanced Apple Mail/Notes access.
