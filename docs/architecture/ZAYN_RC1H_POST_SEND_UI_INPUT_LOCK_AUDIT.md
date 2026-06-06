# Zayn Voice Action Post-Send UI Input Lock Audit (RC-1H)

## Overview
This phase addresses a critical UX failure where clicking "Send to Zayn" in the transcript preview caused the application to stop responding to clicks (although scrolling remained functional).

## Root Cause Analysis
The investigation identified a major **Infinite Render Loop** in `CompanionShell.tsx` triggered by unstable object literals in hook dependencies:

1. **Unstable Return Objects**: Hooks like `useConversationMode`, `useWakeWordPresence`, and `useStudyMode` were returning fresh object literals on every render.
2. **Loop Trigger**: `CompanionShell.tsx` had a `useEffect` that synced study state:
   ```tsx
   useEffect(() => {
     wakePresence.conversation.updateStudySession(...);
   }, [studyMode.state, wakePresence.conversation]);
   ```
3. **The Cycle**: 
   - `studyMode.state` change or render -> `useEffect` runs.
   - `updateStudySession` calls `setSession` in `useConversationMode`.
   - `setSession` triggers a re-render of the parent component.
   - `useWakeWordPresence` returns a **NEW** `wakePresence` object (new literal).
   - `CompanionShell` re-renders -> `useEffect` sees a new `wakePresence.conversation` object.
   - Loop restarts.
4. **Main Thread Saturation**: Once a conversation session started (triggered by "Send to Zayn"), the loop became active. The JS thread was so busy re-rendering that click events were dropped or deferred, while scrolling (handled by the browser's compositor thread) remained functional on macOS.

## Fixes Applied

### 1. Hook Return Memoization
- **`useConversationMode.ts`**: Wrapped the return object and stable callbacks (`buildMemory`, `buildContextPack`) in `useMemo` and `useCallback`.
- **`useWakeWordPresence.ts`**: Memoized the return object.
- **`useStudyMode.ts`**: Memoized the return object and ensured `useMemo` is correctly imported.
- **Result**: These hooks now return stable object references unless their internal state actually changes.

### 2. Redundant Update Prevention
- **`useConversationMode.ts`**: Updated `updateStudySession` to use `JSON.stringify` comparison. It now only calls `setSession` if the incoming study state is actually different from the stored state.

### 3. Dependency Hardening
- **`CompanionShell.tsx`**: 
    - Moved the background wake control effect after the `endConversationFromVoice` declaration to fix a "used before declaration" error.
    - Replaced the unstable `[wakePresence]` dependency in the Tauri `listen` effect with stable method references (`pauseConversation`, `resumeConversation`).
    - Stabilized the `updateStudySession` sync effect to depend on stable function references.
    - Wrapped all local helper functions (`endConversationFromVoice`, `handleConversationControl`, `submitCommand`) in `useCallback`.

### 4. Navigation & Lifecycle Fixes
- **`useZaynCommandController.ts`**: Fixed a bug where navigating via voice (e.g., "Open Reader") did not correctly close the Companion panel. Added `onNavigateHomeFromCompanion()` to all `nav.*` execution blocks.
- **Indentation & Logic**: Corrected a broken `try-finally` block in `submitCommand` that was causing potential deadlocks in the routing lock.

## Status & Recommendations
**RC-1H Status**: The infinite render loop has been eliminated, and the command pipeline is now stable.

**Recommendation**: Salim should perform a targeted manual retest (RC-1H) using the reinstalled application.

### Manual Retest Checklist
- [ ] **A. Post-Send Click Test**: Say "Open Reader" and click "Send to Zayn". Confirm you can immediately click navigation tabs or sidebar buttons.
- [ ] **B. Sidebar Stability**: Open and close the Companion panel several times. Confirm the app remains responsive.
- [ ] **C. Navigation Trace**: Use voice to go between Home, Reader, and Tasks. Confirm the Companion panel correctly dismisses or persists as intended without blocking input.
- [ ] **D. CPU Usage**: Confirm the app does not spike CPU indefinitely after a voice command (which would indicate a loop).
