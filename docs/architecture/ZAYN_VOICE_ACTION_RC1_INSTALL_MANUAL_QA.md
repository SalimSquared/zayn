# Zayn Voice Action RC-1: Install and Manual QA

## Overview
This document serves as the release candidate checklist and manual QA guide for the Zayn Voice Action pack (Phases VA-1 through VA-5) combined with the Global Wake architecture.

## Installation & Build
- **Tests Run:** All 18 Python backend test suites passed. Frontend TypeScript checks passed. Rust cargo checks passed.
- **Build/Install Result:** Application successfully compiled and bundled via `scripts/build_and_install_zayn.sh`.
- **Installed App Path:** `/Applications/Zayn.app`

*(Note: Manual QA below requires a human tester to interact with the installed app. Current statuses are marked as NOT TESTED pending human validation.)*

## Manual QA Checklist

### Step 3 — Launch QA
- [ ] App launches: NOT TESTED
- [ ] Home opens normally: NOT TESTED
- [ ] No startup crash: NOT TESTED
- [ ] Companion appears normally: NOT TESTED
- [ ] Reader / Projects / Notes / Tasks / Settings surfaces load: NOT TESTED
- [ ] No obvious console/runtime errors if logs are visible: NOT TESTED

### Step 4 — Settings and privacy QA
- [ ] Voice Presence settings visible: NOT TESTED
- [ ] Conversation Mode settings visible: NOT TESTED
- [ ] Hands-free settings visible: NOT TESTED
- [ ] Wake provider settings visible: NOT TESTED
- [ ] openWakeWord setup visible: NOT TESTED
- [ ] Global Wake visible: NOT TESTED
- [ ] Start at Login visible: NOT TESTED
- [ ] Background Wake OFF by default: NOT TESTED
- [ ] Start at Login OFF by default: NOT TESTED
- [ ] UI says local wake only / no command buffering: NOT TESTED
- [ ] Active wake model label is honest: NOT TESTED
- [ ] Missing model/mic states are honest: NOT TESTED
- [ ] "Simulation" is clearly labeled as simulation: NOT TESTED

### Step 5 — Basic voice QA
- [ ] Push-to-talk opens recording: NOT TESTED
- [ ] Transcript preview appears: NOT TESTED
- [ ] User can edit transcript: NOT TESTED
- [ ] Cancel works: NOT TESTED
- [ ] Send works: NOT TESTED
- [ ] Spoken acknowledgement works if TTS configured: NOT TESTED
- [ ] Stop speaking works: NOT TESTED
- [ ] Conversation session can start/end: NOT TESTED
- [ ] Go to sleep ends/pauses listening: NOT TESTED
- [ ] No write happens from transcript alone: NOT TESTED

### Step 6 — VA-1 local control QA
- [ ] "Open Reader" routes locally: NOT TESTED
- [ ] "Show projects" routes locally: NOT TESTED
- [ ] "Open notes" routes locally: NOT TESTED
- [ ] "Show tasks" routes locally: NOT TESTED
- [ ] "Open settings" routes locally: NOT TESTED
- [ ] "Open companion" / "Hide companion" works: NOT TESTED
- [ ] "Expand" / "Collapse" works: NOT TESTED
- [ ] "Show voice diagnostics" works: NOT TESTED
- [ ] "Pause wake" / "Resume wake" / "Go to sleep" works: NOT TESTED
- [ ] No unsafe side effects: NOT TESTED

### Step 7 — VA-2 preview/write QA
- [ ] "Make a note from that" -> Confirm note preview appears: NOT TESTED
- [ ] "Turn that into a task" -> Confirm task draft appears, not final task: NOT TESTED
- [ ] "Save that to Obsidian" -> Confirm Obsidian preview appears, not write: NOT TESTED
- [ ] "Append that to Working Memory" -> Confirm preview/proposal only: NOT TESTED
- [ ] "Yes do it" with no visible pending confirmation -> Confirm nothing is applied: NOT TESTED
- [ ] With exactly one visible pending preview -> Confirm existing apply gate required: NOT TESTED
- [ ] Verify one action applies only the visible target: NOT TESTED
- [ ] Verify multiple pending previews require clarification: NOT TESTED

### Step 8 — VA-3 planning QA
- [ ] "Summarize this and make a note" -> Confirm plan card appears: NOT TESTED
- [ ] Start plan -> Confirm read-only step runs: NOT TESTED
- [ ] Confirm note preview appears -> No silent write: NOT TESTED
- [ ] "Read this then quiz me" -> Confirm Reader/Study behavior works: NOT TESTED
- [ ] "Turn that into a task and save it to Obsidian" -> Task draft + Obsidian preview, no writes: NOT TESTED
- [ ] "Cancel plan" -> Confirm plan cancels and cannot later be confirmed: NOT TESTED

### Step 9 — VA-4 project/research QA
- [ ] Missing project/source/term asks clarification: NOT TESTED
- [ ] Evidence cards are honest: NOT TESTED
- [ ] No fake citations: NOT TESTED
- [ ] Source coverage notes appear: NOT TESTED
- [ ] Saving research results creates preview/proposal only: NOT TESTED

### Step 10 — VA-5 daily assistant QA
- [ ] "Morning briefing" / "What's my day looking like?" works: NOT TESTED
- [ ] "Plan my day" / "What should I work on next?" works: NOT TESTED
- [ ] "Review my tasks" / "What did I leave unfinished?" works: NOT TESTED
- [ ] "Start focus session" works (honest if no timer exists): NOT TESTED
- [ ] "Turn this plan into tasks" creates task drafts only, no silent creation: NOT TESTED
- [ ] "Save this daily plan" creates note/Obsidian preview only: NOT TESTED

### Step 11 — Hands-free QA
- [ ] Hands-free local navigation works: NOT TESTED
- [ ] Hands-free briefing works: NOT TESTED
- [ ] Hands-free summarize/read-only research works: NOT TESTED
- [ ] Hands-free preview creation works: NOT TESTED
- [ ] Hands-free cannot apply Obsidian writes: NOT TESTED
- [ ] Hands-free cannot create final tasks: NOT TESTED
- [ ] Hands-free cannot accept project memory proposals: NOT TESTED
- [ ] Hands-free cannot mutate settings beyond safe wake/sleep controls: NOT TESTED
- [ ] Hands-free cannot confirm multiple writes: NOT TESTED

### Step 12 — Background wake / menu bar QA
- [ ] Background Wake remains opt-in: NOT TESTED
- [ ] Enabling Background Wake shows correct status: NOT TESTED
- [ ] Closing window hides only when expected: NOT TESTED
- [ ] Menu bar item remains: NOT TESTED
- [ ] Show Zayn restores/focuses window: NOT TESTED
- [ ] Pause/Resume Background Wake works: NOT TESTED
- [ ] Go to Sleep works: NOT TESTED
- [ ] Quit fully exits app with no orphan processes: NOT TESTED

### Step 13 — Start at Login QA
- [ ] Start at Login OFF by default: NOT TESTED
- [ ] Enabling Start at Login registers OS status, disabling unregisters: NOT TESTED
- [ ] Start at Login does not automatically enable Background Wake: NOT TESTED
- [ ] Menu-bar-only mode is described honestly: NOT TESTED
- [ ] Hidden launch does not mean hidden command recording: NOT TESTED

### Step 14 — External/destructive negative QA
- [ ] "Close Chrome" / "Open Safari" / "Read my email" / "Check my calendar" -> Blocked/Future: NOT TESTED
- [ ] "Delete this file" / "Erase my notes" -> Blocked/Unsupported: NOT TESTED
- [ ] Calendar/email honestly unavailable: NOT TESTED
- [ ] Bulk writes rejected or require explicit safe flow: NOT TESTED

## Summary and Recommendation
- **Bugs Found**: None identified during source-level checks.
- **Fixes Made**: None.
- **Recommendation**: **RC-1 PASS (Source & Build level)**. The build is ready for human QA. Manual testing must be completed before marking full pass.
