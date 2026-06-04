# Zayn Next Build Mission Recommendation

## Recommended First Mission

Build Phase 1: In-app Companion Shell UI only.

This should be a frontend-only mission unless the implementation discovers a
small type or API-client need. It should add no microphone, no external app
permissions, no global overlay, no WebSocket route, no Obsidian writes, and no
Claude Code behavior.

## Why This Should Come First

This phase gives Zayn the most useful Clicky/Jarvis feeling with the least risk:
a nearby assistant surface that shows current context and states. It validates
the product shape before Zayn takes on audio, native permissions, streaming
events, external app access, or action execution.

It also fits the current codebase. `App.tsx` already owns document selection,
reader selection, active segment/playback, assistant status, settings state, and
the document ask handler. `AssistantPanel.tsx`, `KnowledgeWeaveModal.tsx`,
`PlaybackBar.tsx`, and `ProjectWizard.tsx` already contain the deeper systems
the companion should later reuse.

## What Should Be Built

Build an in-app companion shell mounted inside the main Zayn window:

- Collapsed companion button/capsule.
- Expanded companion panel.
- Context chips for active document, selected passage, active segment, assistant
  readiness, and TTS/read-aloud state.
- Visible state indicator with idle, thinking, speaking-disabled, voice-disabled,
  and action-disabled states.
- Text command input as a non-submitting or locally handled shell field if Phase
  1 is strictly UI-only.
- Quick action placeholders for explain selection, ask current document, read
  selected text, save to Obsidian preview, and ask project.
- Disabled voice button with clear unavailable state, but no microphone request.
- Responsive layout that does not cover the playback bar or collide with the
  Zayn drawer.

## What Should Be Explicitly Avoided

- No microphone permission.
- No `MediaRecorder`.
- No always-on listening.
- No global shortcut.
- No Tauri companion window.
- No screen capture.
- No WebSocket endpoint.
- No backend companion route.
- No Apple Mail/Calendar/Notes access.
- No Obsidian write or apply.
- No project memory proposal creation.
- No Claude Code prompt preparation or spawning.
- No browser automation.
- No code copied from Clicky or Jarvis.
- No dependency install from `_reference/clicky` or `_reference/jarvis`.

## Exact Acceptance Criteria

- `git status --short` is reviewed before edits.
- Only app files needed for the shell are modified.
- Private files remain untouched:
  `academicstudy.md`, `deeplearning.md`, `obsidianmission.md`, and
  `/Users/salim/Zayn Vault/working_with_salim.md`.
- `_reference/` remains ignored and unused as code.
- Companion collapsed state is visible and can be opened/closed.
- Expanded state shows current context chips.
- When a document is selected, the companion names the document.
- When a passage is selected, the companion shows a selected-passage chip.
- When no document is selected, the companion gracefully shows no active
  document context.
- Voice control is visibly disabled or marked future without asking for
  permission.
- Action cards are placeholders only, or disabled if included.
- No backend route is required for the shell.
- No Obsidian files are written.
- No macOS permissions are requested.
- UI does not overlap incoherently with the reader, workspace drawer, modal
  scrims, or playback bar.
- `npm run build` passes.

## Likely Frontend Files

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

Possible but not required:

- `apps/web/src/components/WorkspacePanel.tsx`
- `apps/web/src/components/PlaybackBar.tsx`

## Likely Backend Files

None for Phase 1.

Backend files should wait unless Phase 2 is approved:

- future `engine/api/routes/companion.py`
- future `engine/api/routes/voice.py`
- future `engine/transcription/service.py`
- future `engine/actions/safety.py`

## Tests and Build Commands

Recommended verification for Phase 1:

```bash
npm run build
```

If the shell touches typed API/client contracts:

```bash
pytest tests/test_project_chat_api.py tests/test_project_context_engine.py tests/test_settings_api.py
```

If no backend files are touched, backend tests are optional for Phase 1.

Before any later install validation:

```bash
bash scripts/build_and_install_zayn.sh
```

That install command should not be part of Phase 1 unless explicitly requested.

## Rollback Plan

Because Phase 1 should be frontend-only, rollback should be simple:

- Remove the new companion component files.
- Remove the `App.tsx` mount and props.
- Remove companion CSS blocks from `apps/web/src/styles.css`.
- Remove any companion-only types from `apps/web/src/types.ts`.
- Re-run `npm run build`.

No backend data migration, Obsidian cleanup, App Support cleanup, or
`/Applications/Zayn.app` change should be necessary.

## Implementation Should Wait

Implementation should wait for approval after this planning pass.

The only recommended first implementation is Phase 1. Everything involving
microphone, WebSocket events, external apps, screen capture, global overlay,
Obsidian apply actions, memory updates, browser automation, or Claude Code
spawning should wait for later explicit approval.
