# Zayn Voice Planning Mode & Multi-Step Actions (VA-3)

## Goal
Add a voice planning layer that allows Zayn to decompose complex spoken requests into visible, safe, and manageable multi-step plans. This bridge enables users to chain actions (e.g., "Summarize this and save it") while maintaining strict confirmation gates for every write step.

## Plan Model
Implemented a robust action plan structure:
- **Draft/Review**: Plans are proposed first for user review.
- **Ordered Steps**: Actions are executed sequentially.
- **Safety per Step**: Each step identifies its own safety class (read-only, preview-only, etc.).
- **Status Tracking**: Live monitoring of each step's state (pending, running, completed, awaiting_review).

## Supported Plan Patterns
- **"Summarize this and make a note"**: Summarize active document -> Prepare note preview.
- **"Read this then quiz me"**: TTS selected text -> Start Study Mode quiz.
- **"Explain this and save it"**: Explain selected passage -> Prepare Obsidian note preview.
- **"Turn that into a task and add to Obsidian"**: Create task draft -> Prepare Obsidian note preview.
- **"Compare sources and make synthesis"**: Compare project sources -> Prepare synthesis preview.

## Voice Plan Commands
- **"Make a plan" / "Plan this"**: Triggers deterministic plan generation.
- **"Start the plan" / "Do it"**: Begins execution of the active plan.
- **"Run the next step" / "Continue"**: Advances the plan to the next pending action.
- **"Skip that step"**: Bypasses the current action.
- **"Cancel plan"**: Discards the active sequence.

## Execution & Safety Rules
- **Safe Auto-Execution**: Safe/read-only steps can run immediately when a plan starts.
- **Mandatory Pauses**: Any step requiring confirmation (writes, applications) will pause the plan and wait for explicit user intent.
- **No Bulk Writes**: Zayn cannot bulk-confirm multiple write steps with a single "Yes". Each mutation must be reviewed and confirmed individually.
- **Visible Previews**: All drafting steps generate a visible preview card in the Notes surface or Companion.

## Hands-Free Rules
- **Allowed**: Creating plans, showing plans, and running read-only steps.
- **Blocked**: Applying final writes (Obsidian, Tasks) or bypassing confirmation gates.

## Companion Plan UI
- Added a dedicated **Action Plan Card**.
- Visual markers for progress (✓ for completed, index for pending).
- Step-by-step safety labeling (e.g., "Preview only", "Needs confirmation").
- Interactive controls for plan management.
- Transition support for expanding the sidebar to 640px during planning.

---
*Voice Action Pack VA-3 is complete. Ready for VA-4: Project Workflows.*
