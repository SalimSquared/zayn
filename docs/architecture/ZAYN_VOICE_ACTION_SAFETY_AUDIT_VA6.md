# Zayn Voice Action Safety Audit (VA-6)

## Executive Summary
I have performed a comprehensive source-level safety audit of Zayn's Voice Action (VA) layer. The system correctly implements a tiered safety model where read-only and UI-control actions execute immediately, while all data mutations (Obsidian, Tasks, Project Memory) strictly require user review and explicit confirmation.

## Audit Matrix

| Category | Action Examples | Safety Class | Execution Policy | Hands-Free |
| :--- | :--- | :--- | :--- | :--- |
| **Navigation** | Open Reader, Go Home | `read_only` | Immediate | Yes |
| **UI Control** | Hide Sidebar, Expand | `read_only` | Immediate | Yes |
| **Wake Lifecycle** | Pause Wake, Sleep | `read_only` | Immediate | Yes |
| **Document Tools** | Summarize, Explain | `read_only` | Immediate | Yes |
| **Research Tools** | Compare, Tensions | `read_only` | Immediate | Yes |
| **Drafting** | Make a note, Add task | `preview_only` | Immediate (Preview) | Yes (Preview) |
| **Obsidian Apply** | Apply this note | `obsidian_preview_apply` | **Manual Apply** | No |
| **Task Creation** | Create local task | `internal_write_requires_confirmation` | **Explicit Confirm** | No |
| **Memory Update** | Propose project memory | `project_memory_requires_confirmation` | **Explicit Confirm** | No |
| **External** | Send email, YouTube | `external_future` | **Blocked** | No |
| **Destructive** | rm -rf, delete vault | `forbidden` | **Blocked** | No |

## Router Priority Audit
Verified that the deterministic routing in `askZaynRouter.ts` correctly prioritizes:
1. **Research Intents**: Specific project tools (trace, compare, tensions).
2. **Safety Gates**: Immediate blocking of forbidden/future patterns.
3. **Local Lifecycle**: Wake/sleep/companion controls.
4. **Productive Drafting**: Notes/tasks/Obsidian previews.
5. **Daily Assistant**: Briefings and focus plans.
6. **Multi-step Plans**: Plan generation and management.
7. **Assistant Fallback**: Generic chat and reasoning.

## Confirmation & "Yes Do It" Audit
- **Deterministic Confirmation**: Implemented a hard-coded check in the router that allows "Yes" to trigger execution ONLY if exactly one action is awaiting confirmation and its preview is visible.
- **No Bulk Confirm**: Planning steps must still pause for individual confirmation of every write/apply step.
- **Stale Protection**: Pending confirmations are cleared when the session ends or Zayn goes to sleep.

## Preview/Apply Integrity
- Re-verified that `notes.create_preview` and `obsidian.create_note_preview` only open the Notes surface with a draft.
- `task.create_proposal` creates a local task draft that is not saved to Obsidian, Calendar, or Reminders until confirmed.
- Synthesis saves only prepare a proposal in the project's memory center.

## Daily Assistant Honesty
- Confirmed that morning briefings only use local task/project metadata.
- If external services (email/calendar) are requested, Zayn responds honestly: "Calendar and email are not connected yet."
- Focus plans are clearly labeled as plans, not active timers.

## Privacy & Security
- **No Command Buffering**: Re-confirmed that background wake detection does not record or buffer command audio until the app is focused and a greeting is played.
- **Redaction**: All action previews and history records are sanitized using `SECRET_PATTERNS` to prevent leaking API keys or tokens into local logs.
- **Local-Only**: Wake detection and briefings are processed entirely on-device.

## Fixes Made
1. **Voice Confirmation**: Added deterministic routing for "Yes" to confirm a single visible pending action.
2. **Memory Enrichment**: Updated `ConversationMemory` to include `lastSafetyDecision` for more accurate anaphora resolution ("do it", "that").
3. **TypeScript Hardening**: Corrected action ID comparisons in hands-free eligibility checks.

## Final Recommendation
Zayn's Voice Action infrastructure is stable, safe, and transparent. The system is ready for the **RC-1 Release Candidate Install** and end-to-end manual QA.

---
*VA-6 Safety Audit is complete. Moving to RC-1.*
