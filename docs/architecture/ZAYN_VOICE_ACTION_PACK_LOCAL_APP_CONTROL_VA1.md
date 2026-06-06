# Zayn Voice Action Pack: Local App Control (VA-1)

## Goal
Expand Zayn's voice command vocabulary with safe, deterministic local application controls. This phase focuses on navigation, UI state management, and voice/wake lifecycle controls that can be executed without LLM overhead or complex confirmation flows.

## Action Taxonomy

| Category | Action ID Prefix | Examples |
| :--- | :--- | :--- |
| **Navigation** | `nav.*` | open home, go to reader, show projects |
| **Companion** | `companion.*` | hide companion, expand sidebar, clear chat |
| **Voice/Wake** | `voice.*` | pause wake, resume wake, go to sleep |
| **Diagnostics** | `diagnostics.*` | show voice diagnostics |
| **Reader** | `reader.*` | pause reading, repeat that, next part |
| **Study** | `study.*` | quiz me, stop quiz, give hint |

## Supported Commands

### 1. Application Navigation
- “Open home” / “Go home”
- “Open Reader” / “Show my documents”
- “Open projects” / “Show projects”
- “Open notes” / “Show notes”
- “Open tasks” / “Show tasks”
- “Open settings” / “Show settings”

### 2. Companion UI Controls
- “Show companion” / “Summon Zayn”
- “Hide companion” / “Dismiss Zayn”
- “Expand sidebar” / “Make bigger”
- “Collapse sidebar” / “Make smaller”
- “Clear conversation” / “New conversation”

### 3. Voice & Wake Controls
- “Pause wake” / “Stop listening”
- “Resume wake” / “Wake up”
- “Go to sleep” / “Goodnight”
- “Show voice diagnostics” / “Background wake status”

### 4. Reader & Study (Existing Refined)
- “Read this” / “Start reading”
- “Pause reading” / “Resume reading”
- “Repeat that” / “Go back”
- “Quiz me” / “Ask me a question”
- “Give me a hint”
- “Stop quiz”

## Safety & Hands-Free Eligibility

- **Read-Only Enforcement**: All VA-1 actions are classified as `read_only` or `internal_ui_control`.
- **Hands-Free Mode**: Safe navigation, UI toggles, and wake controls are explicitly permitted for auto-execution in hands-free mode.
- **Blocked/Future**: External app control (“Close Chrome”), file deletion (“Delete this file”), and silent writes to Obsidian remain blocked or future-oriented.
- **No Command Buffering**: Re-confirmed that background wake detection remains local-only and does not buffer audio until the app is visible.

## Execution Behavior
- **Deterministic Routing**: UI commands are matched via regex aliases in `askZaynRouter.ts` before being passed to the general assistant.
- **Immediate Execution**: Recognized local actions are added to the `autoAction` list in `useZaynCommandController.ts` for immediate execution.
- **Verbal Feedback**: Concise spoken confirmations are provided for all successful local actions (e.g., “Opening Reader”, “Wake paused”).

## Manual QA Checklist
1. [ ] “Open Reader” -> Navigation succeeds.
2. [ ] “Hide companion” -> Companion panel closes.
3. [ ] “Summon Zayn” -> Companion panel opens.
4. [ ] “Expand” -> Sidebar widens to 640px.
5. [ ] “Pause wake” -> Background status shows “Paused”.
6. [ ] “Resume wake” -> Background status shows “Active”.
7. [ ] “Go to sleep” -> Conversation ends and wake pauses.
8. [ ] “Show diagnostics” -> Settings opens to Advanced/Diagnostics.
9. [ ] “Clear conversation” -> History is removed.
10. [ ] Hands-free navigation -> “Open Home” auto-executes without review.
11. [ ] Unsafe commands -> “Delete my vault” is blocked/forbidden.

---
*Voice Action Pack VA-1 is complete. Ready for VA-2: Notes & Tasks.*
