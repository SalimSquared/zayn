# UI Action Audit — Zayn

**Date:** 2026-05-22  
**Scope:** Every interactive button and action end-to-end (click → handler → API → response → state update → user feedback).

---

## Action Inventory

| Area | Control | File | Expected behavior | Handler / API path | Status | Fix made |
|------|---------|------|-------------------|-------------------|--------|----------|
| **Reader** | Play/Pause | PlaybackBar | Toggle segment audio playback | `p.toggle()` → engine playback | ✅ Working | — |
| **Reader** | Next / Prev segment | PlaybackBar | Advance or rewind one segment | `p.next()` / `p.prev()` | ✅ Working | — |
| **Reader** | Speed select | PlaybackBar | Change playback rate | `p.changeRate(val)` | ✅ Working | — |
| **Workspace** | Open Zayn (handle) | WorkspacePanel | Open drawer when document selected | `onOpen()` → `isOpen = true` | ✅ Working | — |
| **Workspace** | Close Zayn (×) | WorkspacePanel | Close drawer | `onClose()` → `isOpen = false` | ✅ Working | — |
| **Chat** | New conversation (+) | AssistantPanel | Create new chat thread | `createConversation()` → `POST /documents/{id}/conversations` | ✅ Working | — |
| **Chat** | Select conversation | AssistantPanel | Switch active thread | `setActiveConversationId()` → loads messages | ✅ Working | — |
| **Chat** | Rename conversation | AssistantPanel | Inline edit of title | `updateConversation()` → `PATCH /documents/{id}/conversations/{id}` | ✅ Working | — |
| **Chat** | Delete conversation | AssistantPanel | Inline confirm → delete thread | `showDeleteConfirm` state → `deleteConversation()` → `DELETE /documents/{id}/conversations/{id}` | ✅ **Fixed** | Replaced `window.confirm()` with inline confirm bar (Tauri WKWebView compat) |
| **Chat** | Selected passage chip × | AssistantPanel | Clear reader text selection | `onClearSelection()` → `setSelectedReaderContext(null)` | ✅ Working | — |
| **Reader** | Text highlight → chip | ReaderView → App → AssistantPanel | Capture reader selection, show chip in Zayn | `mouseup` → `onSelectionChange(ReaderSelection)` → `selectedReaderContext` state | ✅ **New** | — |
| **Chat** | Send message (Enter / button) | AssistantPanel | Submit question, display thinking, show answer | `handleAsk()` → `onAsk()` → backend → `setMessages()` | ✅ Working | — |
| **Chat** | Mode pills (Ask/Teach/Drill…) | AssistantPanel | Change ask mode before sending | `setMode(m)` | ✅ Working | — |
| **Chat** | Follow-up chips | AssistantPanel | Pre-fill question in selected mode | `handleFollowUp(f)` | ✅ Working | — |
| **Chat** | Thread memory toggle | AssistantPanel | Expand/collapse conversation summary | `setIsMemoryOpen(!isMemoryOpen)` | ✅ Working | — |
| **Chat** | Refresh thread memory | AssistantPanel | Re-generate summary | `refreshConversationSummary()` → `POST /documents/{id}/conversations/{id}/summary` | ✅ Working | — |
| **Chat** | Listen (audio) | AssistantPanel | Generate and play TTS for message | `toggleMessageAudio(msg)` → `POST /tts/messages/{docId}/{convId}/{msgId}` | ✅ Working | — |
| **Chat** | Auto-prepare audio | AssistantPanel | Pre-fetch TTS as soon as Zayn responds | `useEffect([messages.length, isAsking])` → `prepareMessageAudio(last)` | ✅ **Fixed** | Added auto-prepare `useEffect` |
| **Chat** | Copy message | AssistantPanel | Copy to clipboard with 2 s "Copied ✓" feedback | async `navigator.clipboard.writeText` + `execCommand` fallback + `setCopiedMessageId` | ✅ **Fixed** | Added async handler, fallback, and state feedback |
| **Chat** | Message menu: Save as Note | AssistantPanel | Create note artifact, show card | `createArtifactFromConversation()` → `POST /documents/{id}/artifacts` | ✅ Working | — |
| **Chat** | Message menu: Save as Artifact | AssistantPanel | Create artifact, show card | same path, different `type` | ✅ Working | — |
| **Chat** | Message menu: Save as Weak Point | AssistantPanel | Create weak point, show card | `createWeakPoint()` → `POST /documents/{id}/weak-points` | ✅ Working | — |
| **Chat** | Message menu: Make Drill | AssistantPanel | Create drill from message, show card | `createDrillItem()` → `POST /documents/{id}/drill-items` | ✅ Working | — |
| **Chat** | Message menu: Create Task / Follow-up | AssistantPanel | Open TaskComposerModal, create task | `proposeZaynAction()` → `POST /actions/propose` → confirm | ✅ Working | — |
| **Chat** | TTS voice reads markdown syntax | engine/api/routes/tts.py | Azure reads "**bold**" literally | raw content sent to TTS | ✅ **Fixed** | `strip_markdown_for_tts()` applied before TTS call |
| **Miss List** | Add weak point | MissListPanel | Create weak point entry | `createWeakPoint()` → `POST /documents/{id}/weak-points` | ✅ Working | — |
| **Miss List** | Edit weak point | MissListPanel | Update mastery/text | `updateWeakPoint()` → `PATCH /documents/{id}/weak-points/{id}` | ✅ Working | — |
| **Miss List** | Delete weak point | MissListPanel | Remove entry | `deleteWeakPoint()` → `DELETE /documents/{id}/weak-points/{id}` | ✅ Working | — |
| **Miss List** | Generate drill | MissListPanel | Create drill from weak point | `generateDrillFromWeakPoint()` → `POST /documents/{id}/weak-points/{id}/generate-drill` | ✅ Working | — |
| **Miss List** | Update drill | MissListPanel | Mark drill done / update status | `updateDrillItem()` → `PATCH /documents/{id}/drill-items/{id}` | ✅ Working | — |
| **Miss List** | Delete drill | MissListPanel | Remove drill entry | `deleteDrillItem()` → `DELETE /documents/{id}/drill-items/{id}` | ✅ Working | — |
| **Settings** | Save settings | AppSettingsModal | Persist all settings | `handleSave()` → `POST /settings` | ✅ Working | — |
| **Settings** | Test voice | AppSettingsModal | Play TTS benchmark | `POST /tts/benchmark` | ✅ Working | — |

---

## Fixes Applied

### 1. TTS reads Markdown syntax aloud
- **Root cause:** `engine/api/routes/tts.py` sent raw `message.content` (which is Markdown) directly to Azure TTS.
- **Fix:** Created `engine/tts/text_normalization.py` with `strip_markdown_for_tts()`. Applied in `tts.py` before the TTS call.
- **Bug found during fix:** Image regex ran after inline-link regex, leaving a bare `!`. Reordered: images processed before links.

### 2. Copy message — no feedback
- **Root cause:** `onClick={() => navigator.clipboard.writeText(msg.content)}` — fire-and-forget, no success/failure signal.
- **Fix:** Async handler with `try/catch`, `execCommand` clipboard fallback, `copiedMessageId` state, "Copied ✓" label for 2 seconds.

### 3. Auto-prepare chat audio not implemented
- **Root cause:** No code triggered TTS pre-generation after Zayn responded; user had to manually click "Listen".
- **Fix:** Added `useEffect([messages.length, isAsking])` in `AssistantPanel.tsx` that calls `prepareMessageAudio(last)` when `isAsking` becomes `false` and the last message is from the assistant.

### 4. Delete chat silently broken in Tauri WKWebView
- **Root cause:** `window.confirm()` returns `false` without showing a dialog in Tauri v2's WKWebView. The confirmation was bypassed and the delete request was never sent.
- **Fix:** Replaced `window.confirm()` with `showDeleteConfirm: boolean` state. Clicking "Delete chat" in the menu: (a) closes the `<details>` menu, (b) sets `showDeleteConfirm = true`. An inline bar appears with Cancel and Delete buttons. The `<details>` menu is closed programmatically via `detailsMenuRef.current.open = false`.
- **Additional fix:** `conversation_store.delete_conversation` now returns `True` if the file existed even when the conversation wasn't in the JSON index (handles data inconsistency after partial deletes).
- **State after delete:** Summary cleared, messages cleared. If conversations remain, switch to the first. If none remain, set `activeConversationId = null` and reload the list from the store.

### 5. Selected reader text context
- **What:** Users can highlight text in the reader and ask Zayn about it directly. The selection appears as a chip above the composer showing the passage preview and page number.
- **Frontend:** `ReaderView` captures `mouseup` on the scroll container, validates the selection is within the reader, collects segment/block/page data attributes, and calls `onSelectionChange(ReaderSelection)`. `App.tsx` holds `selectedReaderContext` state and threads it to `WorkspacePanel` → `AssistantPanel`.
- **Backend:** `AskRequest.selected_context` receives a `SelectedContextModel`. `build_assistant_prompts` prepends a labelled passage block to the user turn when present, instructing the LLM to treat it as primary source material.
- **Cleared on:** document switch, × button in chip, or when the user submits (selection persists until manually cleared).

---

## Files Changed

| File | Change |
|------|--------|
| `engine/tts/text_normalization.py` | **Created** — `strip_markdown_for_tts()` |
| `engine/api/routes/tts.py` | Import `strip_markdown_for_tts`, apply before TTS call |
| `apps/web/src/components/AssistantPanel.tsx` | `copiedMessageId` state, async copy handler, auto-prepare `useEffect`, inline delete confirm, selected context chip |
| `tests/test_tts_markdown_normalization.py` | **Created** — 16 unit tests, all passing |
| `engine/storage/conversation_store.py` | `delete_conversation` returns `True` if file existed even if not in JSON index |
| `engine/api/routes/assistant.py` | `SelectedContextModel`, `AskRequest.selected_context` |
| `engine/assistant/prompting.py` | `selected_context` param prepends passage block to user turn |
| `apps/web/src/types.ts` | `ReaderSelection` interface, `AskDocumentRequest.selected_context` |
| `apps/web/src/components/ReaderView.tsx` | `mouseup` selection capture, `data-block-id` and `data-page-number` on spans |
| `apps/web/src/App.tsx` | `selectedReaderContext` state, threaded to `WorkspacePanel` |
| `apps/web/src/components/WorkspacePanel.tsx` | `selectedContext` and `onClearSelection` props threaded to `AssistantPanel` |
| `apps/web/src/styles.css` | `.zayn-delete-confirm`, `.zayn-delete-actions`, `.btn-danger`, `.reader-context-chip*` |
| `tests/test_conversation_store.py` | Added: two-conv delete, missing-id returns False |
| `tests/test_conversation_api.py` | Added: DELETE via API, 404 on missing, list after delete |
| `tests/test_assistant_selected_context.py` | **Created** — 13 checks for prompt builder and API route |
| `docs/SELECTED_TEXT_CONTEXT.md` | **Created** — full feature doc with data types and verification checklist |

---

## Manual Smoke Test Checklist

### Chat audio
- [ ] Open a document, open Zayn, ask a question
- [ ] Immediately after Zayn responds, the "Listen" button should show "Preparing…" without clicking it (auto-prepare triggered)
- [ ] After a few seconds, "Listen" becomes playable; click it — audio plays without re-downloading
- [ ] Audio does NOT read "**bold**" or "asterisk asterisk bold asterisk asterisk" — only the clean text

### Copy message
- [ ] Click the "…" menu on an assistant bubble
- [ ] Click "Copy"
- [ ] Button label changes to "Copied ✓" for ~2 seconds, then reverts to "Copy"
- [ ] Paste the content elsewhere — the full message text is on the clipboard

### Delete chat
- [ ] Click the "…" conversation menu
- [ ] Click "Delete" — an inline confirmation bar appears (no browser dialog)
- [ ] Click Cancel — bar disappears, conversation is unchanged
- [ ] Click "Delete" again, then confirm Delete — conversation removed from list
- [ ] If another conversation exists, UI switches to it automatically
- [ ] If no conversations remain, UI shows blank state and reloads the list

### Selected reader text context
- [ ] Highlight a passage in the reader (at least a few words)
- [ ] The "Selected passage" chip appears above the composer in the Zayn drawer
- [ ] Chip shows the correct page number and a preview of the text
- [ ] Type a question and send — Zayn's answer is grounded in the selected passage
- [ ] Click × — chip disappears, placeholder reverts to normal
- [ ] Switch to a different document — chip is cleared automatically
- [ ] Highlighting text inside the Zayn drawer itself does NOT produce a chip

### Message menu actions
- [ ] "Save as Note" → card appears below the bubble showing the note title
- [ ] "Save as Weak Point" → card appears below the bubble
- [ ] "Make Drill" → card appears
- [ ] "Create Task" → task composer modal opens, task created, card appears

### TTS voice (Azure)
- [ ] Settings → Voice → Test Voice button plays a clean spoken sentence
- [ ] Markdown-heavy Zayn response is spoken without symbols when played via "Listen"
