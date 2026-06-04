# Reader Legacy Assistant Cleanup Notes

Phase K-5 retired the old Reader right-drawer assistant wrapper.

## Removed

- `apps/web/src/components/WorkspacePanel.tsx`
- Legacy visible drawer/handle CSS:
  - `.workspace`
  - `.zayn-drawer`
  - `.zayn-handle`
  - `.drawer-*`
  - `.mode-switch`
  - `.mode-tab`
  - `.workspace-scroll`
  - `.workspace-empty`

## Preserved

- `AssistantPanel.tsx` remains in the codebase as a dormant deep document
  assistant/study surface.
- Study artifact, note, miss-list, and task APIs/styles remain because they are
  either used by current notebook surfaces or valuable future document-study
  capabilities.

## Current Rule

Reader should expose one normal assistant doorway: Zayn Companion. Reader tools
live in `ReaderToolRail` and `ReaderToolDrawer`. Any future deep document chat
surface should be introduced deliberately, not through the retired floating
handle/drawer pattern.
