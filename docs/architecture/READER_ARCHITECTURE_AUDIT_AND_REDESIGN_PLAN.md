# Reader Architecture Audit and Redesign Plan

## 1. Executive Summary

The Reader has become unstable because its UI now mixes three product modes in one surface:

- Library/setup: import, select, inspect, delete, and prepare documents.
- Reading: render one active document, select passages, and play segment TTS.
- Assistant/study: ask Zayn, create note previews, create follow-ups, and use voice input.

The codebase currently has a mostly clear data spine in `App.tsx`: `selectedDocumentId` is the effective active document ID, `selectedDocument` is derived from it, `segments` are loaded by `openDocument`, and `usePlayback(selectedDocumentId, segments)` binds TTS playback to that document. The instability came from adding more UI modes around that spine without creating an explicit Reader mode/state model. `ReaderWorkspace.tsx` now owns rail/panel state, performs local Ask Zayn routing, displays library/setup controls, and gates the canvas. `App.tsx` owns document data, routing, playback, modals, and Companion context. `CompanionShell.tsx` independently builds context snapshots from the same props. Older document companion surfaces still exist (`WorkspacePanel.tsx`, `AssistantPanel.tsx`, `zayn-handle`, `.workspace`, `.zayn-drawer`) and remain a source of conceptual and CSS overlap.

The redesign should not add capabilities. It should simplify ownership:

- `App.tsx` remains the application shell and data loader.
- Reader should get an explicit state model: `readerMode`, `activeReaderDocumentId`, and `lastReaderDocumentId`.
- `ReaderWorkspace` should coordinate Reader modes, not contain every tool implementation.
- Library/setup, tool drawer, document canvas, playback dock, and passage tools should be split into focused components.
- Companion should read a single `ReaderContext` object, not reconstruct Reader truth from scattered props.
- Playback should be docked inside Reader when on Reader, and only global when audio is active outside Reader.

## 2. Current User-Visible Problems

- Reader can look empty or broken because the library/setup panel and the canvas express different concepts of "current" document.
- Navigation to Reader has oscillated between auto-opening old documents and clearing active document state, because there is no explicit product distinction between "Reader library mode" and "Reader reading mode."
- Reader spends too much visual budget on chrome: global sidebar, Reader rail, Reader panel, document canvas, Companion tab/drawer, and bottom playback can all appear together.
- Companion and Reader are entangled: Companion context, quick actions, voice input, and Reader selected passage state all depend on App-level props but are visually layered over Reader.
- Playback is global fixed UI but semantically Reader-specific, which makes alignment fragile.
- Legacy document assistant code remains in the repo and CSS, increasing the chance of duplicated assistant entry points.

## 3. Current Reader Component Map

| Component/file | Current responsibility | Props/state owned | Callbacks/actions | Assessment |
|---|---|---|---|---|
| `apps/web/src/App.tsx` | Main shell, routing, document list, active document ID, segments, sections, filters, parser status, playback, modals, Companion wiring | Owns `documents`, `selectedDocumentId`, `segments`, `sections`, `activeSection`, `selectedReaderContext`, `openDocumentTool`, `activeView`, `playback` via `usePlayback` | `openDocument`, imports, delete, parse, filter, ask document, bookmark navigation, navigation callbacks | Keep, but extract Reader controller/state hook. Too much Reader-specific orchestration lives inline. |
| `ReaderWorkspace.tsx` | Reader shell, side rail, side panel sections, import/library/passage/audio/notes/more UI, local routeAskZayn actions, canvas empty-state gate | Owns `parserMode`, `isPanelExpanded`, `activePanelSection`, bookmarks, local ask result | Calls import, select/delete doc, open setup, ask document action, simulated quick actions | Split. It mixes layout, library, tools, action routing, bookmark previews, and canvas gating. |
| `ReaderView.tsx` | Actual document renderer: header, document menu, section nav, selection capture, segment rendering, active segment scroll | Owns header reveal/hover state | Select segment, selection change, load/prepare sections, bookmark segment, open setup/notebook/edit | Keep mostly as-is, but split header/section nav later. It is the least broken part. |
| `PlaybackBar.tsx` | Global fixed segment playback UI | Stateless; reads `PlaybackController`, current patch also receives document/loading | Calls playback controls | Keep behavior, but move Reader alignment into `ReaderAudioDock`. |
| `usePlayback.ts` | Segment-level TTS controller, audio element, progress persistence, preload cache | Owns active segment, playback flags, diagnostics, audio refs | Calls `/tts/segments`, `/documents/{id}/progress` | Keep mostly as-is. Needs reset semantics documented when active document changes. |
| `CompanionShell.tsx` | Floating Companion shell, builds `ContextSnapshot`, owns open/closed state, command controller | Owns `isOpen`, command text, task summary | Runs `useZaynCommandController`, passes context to panel/voice | Keep but simplify context input. It should receive a prebuilt app/reader context summary from App or a hook. |
| `CompanionPanel.tsx` | Drawer composition: header, context strip, command input, voice, results, quick actions | Stateless composition | Submit typed/voice command, execute/cancel action | Keep mostly as-is after context simplification. |
| `CompanionContextChips.tsx` | Context strip and diagnostic details | Stateless derived display | None | Keep, but make it consume a smaller public context model. |
| `CompanionQuickActions.tsx` | Surface-based quick command chips | Stateless | Submits command strings | Keep but ensure Reader chips respect whether a document/passage exists. |
| `VoicePushToTalkButton.tsx` | In-app push-to-talk status, recording/transcription lifecycle, transcript preview | Owns voice status, transcript, timers, abort controller | Calls `/voice/status`, `/voice/transcribe`, submits transcript | Keep. It must remain an input source only, not a separate assistant. |
| `WorkspacePanel.tsx` | Legacy right-edge document companion using `.zayn-handle` and `AssistantPanel` | Receives document and selected context | Opens/closes old workspace panel | Remove/retire after confirming unused. It duplicates Companion. |
| `AssistantPanel.tsx` | Large document-scoped chat, conversations, artifacts, weak points, drills, actions, message TTS, Knowledge Weaving | Owns many chat/study states | Calls document conversation, artifact, task, weaving, TTS endpoints | Keep as a legacy/deep document chat candidate, but do not expose as another Reader assistant doorway by default. |

## 4. Current Reader State Map

| State item | Variable/source | Owner | Set by | Read by | Persisted? | Derived? | Staleness/contradiction risk |
|---|---|---|---|---|---|---|---|
| Document library | `documents` | `App.tsx` | `listDocuments`, import, delete, reprocess/parse refresh | Home, ReaderWorkspace, Projects source intake, command modal | Backend/App Support | No | Can be non-empty while no active document exists; UI must present this as library, not current. |
| Active/open document ID | `selectedDocumentId` | `App.tsx` | `openDocument`, delete cleanup, reader-library clearing, bookmark navigation, import | `selectedDocument`, `usePlayback`, ReaderWorkspace, modals, ask document | No direct persistence | No | Central source of truth, but historically overloaded as both "selected in library" and "open in canvas." |
| Active/open document object | `selectedDocument` | `App.tsx` | Derived from `documents.find` | ReaderWorkspace, ReaderView, Companion, Home, PlaybackBar | No | Yes | Can be null if document list refresh drops ID. Must be treated as active only when ID and object agree. |
| Last Reader document | `lastReaderDocumentIdRef` | `App.tsx` | `openDocument`, delete cleanup | Currently only cleanup/ref logic | In-session only | No | Should become explicit `lastReaderDocumentId`, used only for Continue. It must not auto-open. |
| Imported document | `imported.document_id` / saved text doc | `App.tsx` | `handleUpload`, `handleSaveTextDocument` | Immediately passed to `openDocument` | Backend | Event result | Safe to auto-open because user explicitly imported. |
| Segments | `segments` | `App.tsx` | `openDocument`, section load/parse, filters, prepare full | ReaderView, usePlayback, Companion active segment lookup, Home context | Backend/document store | No | If cleared while `selectedDocument` remains, playback and Reader can show "no readable text." |
| Sections/active section | `sections`, `activeSection` | `App.tsx` | `openDocument`, load/parse/prepare | ReaderView, SettingsPanel, parse modals | Backend/document store | No | Large-document mode depends on consistency with selected document. |
| Selected passage | `selectedReaderContext` | `App.tsx` | `ReaderView` selection callback, open/clear document, Reader navigation clearing | ReaderWorkspace passage tools, Companion context, askDocument, Home | No | No | Can become stale if document changes unless cleared. Current code clears during `openDocument` and library navigation. |
| Active segment | `playback.activeSegmentId` | `usePlayback` | Progress load, segment click, playback controls, bookmark navigation | ReaderView, Companion, contextSnapshot, AssistantPanel/Study panels | Progress endpoint persists active segment | No | Can outlive segment list unless playback resets on document/segments change. |
| Playback state/TTS | `playback` from `usePlayback(selectedDocumentId, segments)` | `usePlayback.ts` | Playback controls, TTS generation, progress load/save | PlaybackBar, ReaderWorkspace audio actions, Companion context | Progress endpoint + cached audio files | No | Global fixed UI makes Reader layout brittle. |
| Document assistant/chat | `AssistantPanel` internal state and App `handleAskZaynDocumentAction` | `AssistantPanel` and App | AssistantPanel endpoints; Companion/Reader quick actions call askDocument | Legacy WorkspacePanel, ReaderWorkspace action stack, Companion actions | Conversation store | Partly | Multiple assistant routes exist: old document drawer and new Companion/action controller. |
| Companion context | `createContextSnapshot(...)` | `CompanionShell`, `ReaderWorkspace` local action simulation, Home | Built from current props at render/command time | Router/actions, voice context prompt, UI context strip | No | Yes | Duplicated construction in multiple places can diverge. |
| Reader panel expanded/collapsed | `isPanelExpanded` | `ReaderWorkspace.tsx` | local toggle, selectedDocumentId effect | ReaderWorkspace CSS classes | No | No | Local UI mode can imply focused reading even when App is in library state. |
| Reader active tool section | `activePanelSection` | `ReaderWorkspace.tsx` | rail button clicks, selectedDocumentId effect | ReaderWorkspace renderPanelSection | No | No | Too many tool concerns inside one component. |
| Global sidebar focus state | `readerFocusShell` | `App.tsx` | Derived from `activeView === "reader" && selectedDocument !== null` | App shell class, Sidebar compact prop | No | Yes | Global nav changes based on document state; good idea, but should depend on explicit `readerMode === "reading"`. |
| Reader setup/focused mode | `hasActiveDocument` in ReaderWorkspace, `readerFocusShell` in App | App and ReaderWorkspace | Derived from selected doc | CSS classes and canvas gate | No | Yes | Currently implicit. Needs explicit `readerMode`. |

## 5. Current Layout and CSS Map

The active app shell is:

- `.app-shell`: CSS grid with `var(--rail-w)` and `minmax(0, 1fr)`.
- `.app-shell--focus-reader`: collapses global rail to 76px when Reader has active document.
- `.rail` / `.rail-compact`: global navigation.
- `.reader-workspace`: Reader root in the main grid area.
- `.reader-workspace--setup`: library/setup mode, currently based on no active document.
- `.reader-workspace--focused`: reading mode, currently based on active document.
- `.reader-workspace-panel`: left Reader panel.
- `.reader-sidepanel-rail`: slim Reader rail, shown only in focused mode.
- `.reader-sidepanel-content`: expanded panel content.
- `.reader-workspace-main`: main canvas area.
- `.reader`: actual ReaderView document surface.
- `.playbar`: fixed bottom playback bar.
- `.companion-shell`: fixed right-side Companion shell/tab/drawer.
- `.zayn-handle`, `.workspace`, `.zayn-drawer`: old WorkspacePanel/AssistantPanel styles still present.

Selectors that currently create layout fragility:

- `.reader-workspace` and `.reader-workspace--focused.*`: multiple column widths and transitions compete with global sidebar collapse.
- `.reader-workspace-panel`: one component represents both setup sidebar and focused tool drawer.
- `.reader-workspace-main`: simply flexes children; empty-state meaning depends on `selectedDocument`.
- `.playbar`, `.app-shell:has(.reader-workspace--focused) .playbar`, `.app-shell--focus-reader:has(...) .playbar`: fixed positioning and multiple offset formulas make playback alignment fragile.
- `.companion-shell`: fixed right-side drawer over the same area as Reader and playback.
- `.zayn-handle` and `.workspace`: old right drawer system still styled, even if not currently mounted from App.
- Responsive rules around `.reader-workspace`, `.reader-workspace-panel`, `.playbar`, and `.companion-shell`: many overrides mean a small change can reintroduce horizontal overflow.

## 6. Contradictory State Risks

1. Library has documents, but no active document:
   - This is valid, but UI must say "Library" or "Recent Documents", not "Current Document."
2. `selectedDocumentId` set but `selectedDocument` null:
   - Can happen if list refresh removes or fails to include the document. Current cleanup effect clears it.
3. `selectedDocument` set but `segments` empty:
   - Valid during loading, failed extraction, or large document section not ready. ReaderView should show "Loading" or "No readable text", not "Choose a document."
4. `selectedReaderContext` from old document:
   - Must be cleared on document change and when returning to Reader library/setup mode.
5. Playback active segment from old segment list:
   - `usePlayback` must reset or validate when document/segments change.
6. Companion context rebuilt in multiple places:
   - CompanionShell and ReaderWorkspace local action simulation can drift if one gets new context fields and the other does not.
7. Legacy AssistantPanel vs Companion:
   - Two document assistant systems can imply two sources of document chat truth.

## 7. Overengineering Findings

### Finding 1: Reader has implicit modes instead of explicit modes

Current code derives setup/focused state from `Boolean(selectedDocument)` in ReaderWorkspace and from `selectedDocument !== null` in App. This is too weak. Product mode should not be inferred solely from a document object.

User-visible problem: Reader can feel broken when it intentionally has no active document, because the canvas empty state looks like a missing document rather than a library/setup mode.

Replacement: add explicit `readerMode: "library" | "reading" | "study"` or equivalent state. `activeReaderDocumentId` exists only in reading/study modes.

### Finding 2: `ReaderWorkspace.tsx` is doing too much

It renders import, library, passage, audio, notes, more, local Ask Zayn results, bookmark loading, rail state, and canvas gating.

User-visible problem: small UI changes accidentally alter document opening semantics.

Replacement: split into `ReaderLibraryPanel`, `ReaderToolRail`, `ReaderToolDrawer`, and `ReaderCanvas`.

### Finding 3: Playback is global but Reader-dependent

`PlaybackBar` is fixed globally and has Reader-specific offset rules.

User-visible problem: playback collides with sidebar/Companion or reads as an independent floating object.

Replacement: wrap playback in `ReaderAudioDock` inside Reader reading mode. Keep global playback only when audio continues outside Reader.

### Finding 4: Companion context is duplicated

`CompanionShell` builds context snapshots. `ReaderWorkspace` also builds a context snapshot for simulated local quick actions.

User-visible problem: quick actions and Companion can disagree about active document/passage.

Replacement: App should build one `AppContextSnapshot` or `ReaderContext` and pass it down. Components should display/act from the same object.

### Finding 5: Legacy document assistant remains in the code path

`WorkspacePanel.tsx` and `AssistantPanel.tsx` still represent a previous right-drawer document companion. They are large and feature-rich, and CSS for `.zayn-handle`, `.workspace`, and `.zayn-drawer` remains.

User-visible problem: multiple possible Zayn surfaces and old CSS increase assistant-surface inflation.

Replacement: retire `WorkspacePanel` from Reader default. Preserve `AssistantPanel` only if needed behind a deliberate "Document chat archive" or merge important capabilities into Companion/action cards.

### Finding 6: Reader controls all compete spatially

Global sidebar, Reader rail, Reader panel, Companion drawer, and playback can all be visible.

User-visible problem: cockpit feeling and horizontal pressure.

Replacement: in reading mode show only quiet global rail, document canvas, optional Companion drawer, and audio dock. Library/tool drawer opens transiently.

## 8. Proposed Reader Architecture

### Product modes

Reader should have explicit modes:

- `library`: no active document; import and document list dominate.
- `reading`: one active document; document dominates; controls are compact.
- `study`: optional future mode for deeper document chat/notebook artifacts.

Navigation rules:

- Clicking global Reader opens `library`.
- Clicking Continue opens `reading` with `lastReaderDocumentId`.
- Clicking a library document opens `reading`.
- Import PDF/Text opens `reading` for the imported document.
- Back to Library clears active document/passage/playback view state but does not delete documents.

### Single source of truth

Recommended state:

```ts
type ReaderMode = "library" | "reading" | "study";

type ReaderSessionState = {
  mode: ReaderMode;
  activeDocumentId: string | null;
  lastDocumentId: string | null;
  activeTool: "library" | "import" | "passage" | "audio" | "notes" | "more" | null;
};
```

Rules:

- `activeDocumentId` is the only open document ID.
- `activeDocument` is derived from `documents`.
- `segments`, `sections`, and `activeSection` are always associated with `activeDocumentId`.
- `selectedReaderContext` is valid only when its `document_id` equals `activeDocumentId`.
- Playback receives `activeDocumentId` and `segments` from the same state.
- Companion receives a derived `ReaderContext` from the same state.

## 9. Proposed Component Structure

```txt
App
  useReaderController
    documents
    readerSession
    activeDocument
    segments/sections
    selectedPassage
    playback
    commands

  Sidebar

  ReaderWorkspace
    ReaderLibraryPanel          // library mode and drawer section
    ReaderToolRail              // compact reading tools
    ReaderToolDrawer            // one active tool section
    ReaderCanvas
      ReaderEmptyState          // library/setup guidance
      ReaderView                // document renderer
    ReaderAudioDock
      PlaybackBar

  CompanionShell
    CompanionPanel
      CompanionContextSummary
      CompanionContextDetails
      CompanionCommandInput
      VoicePushToTalkButton
      ActionResultStack
      CompanionQuickActions
```

### Component recommendations

- `useReaderController`: new hook extracted from App. Owns document open/close/import/delete/load/section/filter state.
- `ReaderWorkspace`: becomes layout coordinator only.
- `ReaderLibraryPanel`: import controls, advanced parser disclosure, recent documents, Continue button.
- `ReaderCanvas`: chooses between setup prompt and `ReaderView`.
- `ReaderToolDrawer`: displays one tool section at a time; no stacked panels.
- `ReaderAudioDock`: localizes playback alignment.
- `CompanionContextSummary`: one-line context display.
- `CompanionContextDetails`: diagnostics behind disclosure.

## 10. Proposed State Model

| Proposed state | Owner | Purpose |
|---|---|---|
| `documents` | `useReaderController` or App | Library list from backend. |
| `readerMode` | `useReaderController` | Explicit product mode: library, reading, study. |
| `activeReaderDocumentId` | `useReaderController` | Only document currently open in canvas. |
| `activeReaderDocument` | derived | Lookup from documents by active ID. |
| `lastReaderDocumentId` | `useReaderController` | Continue affordance only; never auto-open. |
| `readerSegments` | `useReaderController` | Segments for active document only. |
| `readerSections` / `activeSection` | `useReaderController` | Large document section state for active document. |
| `selectedPassage` | `useReaderController` | Valid only for active document. |
| `activeReaderTool` | `ReaderWorkspace` or controller | Which drawer section is open. |
| `playback` | `usePlayback(activeReaderDocumentId, readerSegments)` | TTS bound to active document. |
| `readerContext` | derived | One object consumed by Companion, router, voice context, and quick actions. |

## 11. Proposed Layout Model

### Library mode

```txt
[Global Sidebar] [Reader Library/Setup]
```

- No Companion by default unless user opens it.
- No main "Choose a document" canvas pretending to be a broken reader.
- Import PDF/Text visible.
- Recent documents visible.
- Continue last document visible if available.

### Reading mode

```txt
[Quiet Global Rail] [Document Canvas + local audio dock] [Optional Zayn Drawer]
```

- Reader rail is compact or hidden behind a single Tools button.
- Tool drawer is transient and one-section-at-a-time.
- Document takes the visual center.
- Playback is aligned to document canvas.

### Narrow widths

- Global rail collapsed.
- Reader tool drawer overlays or becomes a top sheet.
- Companion overlays from the right but is width-constrained.
- No horizontal scroll.

## 12. Companion Simplification Relationship

Companion should stay conversation-first:

- Default: header, compact context strip, unified text/voice composer, results, suggested chips.
- Diagnostics: inside Details only.
- Reader library mode context: `Reader`.
- Reader reading mode context: `Reader · {document title}`.
- Selected passage context: `Reader · Selected passage`.
- Obsidian/TTS/provider internals shown only when relevant or inside Details.
- Voice transcript preview remains mandatory before command execution.

Companion should not own Reader truth. It should receive a derived context from App/Reader controller.

## 13. Playback and TTS Relationship

Current:

- `usePlayback(selectedDocumentId, segments)` is correct in principle.
- `PlaybackBar` is fixed globally and conditionally visible.
- `PlaybackBar` status now distinguishes no document from active document with no segments.

Proposed:

- Keep `usePlayback`.
- Add `ReaderAudioDock` to render `PlaybackBar` inside Reader reading mode.
- Outside Reader, show compact global playback only if audio is active.
- Reset/validate playback active segment when active document or segment list changes.

## 14. Implementation Phases

### Phase K-1: Extract Reader controller without visual redesign

- Add `useReaderController`.
- Move document open/import/delete/load/filter/section state out of App.
- Preserve current UI behavior.
- Add tests or build checks for open/select/import/delete state transitions.

### Phase K-2: Explicit Reader modes

- Introduce `readerMode`.
- Global Reader navigation opens library mode.
- Continue/library/import explicitly opens reading mode.
- Remove auto-open behavior permanently.
- Ensure selected passage and playback context clear on library mode.

### Phase K-3: Component split

- Extract `ReaderLibraryPanel`, `ReaderToolRail`, `ReaderToolDrawer`, `ReaderCanvas`, `ReaderAudioDock`.
- Keep `ReaderView` mostly intact.
- Remove local Ask Zayn routing duplication from ReaderWorkspace and route through shared command controller where possible.

### Phase K-4: Layout simplification

- Redefine CSS around two Reader layouts: library and reading.
- Remove triple-sidebar default.
- Move playback alignment into ReaderAudioDock.
- Keep Companion overlay constrained.

### Phase K-5: Legacy assistant cleanup

- Confirm whether `WorkspacePanel.tsx` is mounted anywhere. If not, mark for removal.
- Decide whether `AssistantPanel.tsx` is still a deep document chat surface or should be folded into Companion.
- Retire `.zayn-handle`, `.workspace`, `.zayn-drawer` CSS if unused.

### Phase K-6: QA and commit

- Manual Reader library/reading/Companion/playback QA.
- Build and install.
- Commit in a focused Reader architecture slice.

## 15. Acceptance Criteria

### Reader setup/library

- Clicking Reader opens library/setup, not an old document.
- Documents are visible and easy to select.
- Import PDF/Text visible.
- Advanced parser options remain behind disclosure.
- Optional Continue last document is explicit.
- No mysterious empty canvas.
- No stale "Current Document" card.

### Reader reading

- Clicking a library document opens it in the main canvas.
- Document title, metadata, text, and segments render.
- Document dominates the screen.
- Playback says Ready when segments exist.
- Companion context says `Reader · {document title}`.
- Selected passage tools work and clear on document change.

### Layout

- No triple-sidebar default.
- No horizontal overflow.
- Global nav quiet in reading mode.
- Reader tools accessible but not dominant.
- Companion can open without pushing the document off-screen.

### Companion

- Compact context strip by default.
- Diagnostics hidden behind Details.
- Voice idle state compact.
- Quick actions are chips.
- No Obsidian disconnected or TTS idle by default.
- Transcript preview remains mandatory.

### Safety

- No silent Obsidian writes.
- No silent task creation.
- No voice auto-execute.
- Project memory/map writes remain explicit.

### Regression

- Home, Projects, Notes, Tasks, Settings open.
- Import PDF/Text works.
- Reader TTS works.
- Summarize document works when document is selected.
- Note preview works and still requires apply.

## 16. Risks and Rollback Plan

Risks:

- Extracting Reader state from App can break imports, filters, large-document sections, bookmarks, or modals if moved too quickly.
- Removing legacy assistant surfaces may hide useful document chat affordances if they are still reachable indirectly.
- Moving playback into Reader can break continued audio outside Reader unless global-active-audio behavior is preserved.
- Explicit library mode may feel slower if Continue is not prominent.

Rollback plan:

- Keep Phase K-1 as refactor-only with no visual changes.
- Gate new Reader layout behind existing CSS classes until behavior is verified.
- Do not delete `AssistantPanel` or `WorkspacePanel` in the first implementation phase.
- Keep `openDocument(documentId)` behavior stable: explicit open loads segments, sections, filters, audit, clears selected passage, and binds playback.
- Build after each phase and install only when Reader document open/import/TTS paths pass manual QA.
