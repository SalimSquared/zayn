# Zayn Voice Action Pack: Notes, Tasks & Obsidian Previews (VA-2)

## Goal
Expand Zayn's voice capabilities from local UI controls into productive drafting actions. This phase enables users to create notes, tasks, and Obsidian previews using natural language, while strictly adhering to a preview-first, confirmation-gated safety model.

## Supported Voice Commands

### 1. Note Drafting
- “Make a note” / “Take a note”
- “Note this” / “Write this down”
- “Save that as a note”
- “Draft a note about this passage”
- “Note my last explanation”

### 2. Task Drafting
- “Make a task” / “Add a task”
- “Turn that into a task”
- “Add this to my follow-ups”
- “Remind me to [topic]” (creates a local task draft)

### 3. Obsidian Integration (Preview Only)
- “Save to Obsidian” / “Add this to my vault”
- “Append to working memory” / “Remember this in Obsidian”
- “Make a project note from this”
- “Save this to the project notes”

### 4. Study Session Integration
- “Save this quiz” / “Save my study notes”
- “Turn this into review questions”
- “Make flashcards from this” (prepares a preview/future placeholder)

## Context Resolution Rules
When a command like “save that” or “make a note” is issued, Zayn resolves the target context in the following priority order:
1. **Active Study**: Last feedback or current question in a study session.
2. **Selected Passage**: Currently highlighted text in the Reader.
3. **Active Segment**: The snippet currently being read or focused.
4. **Last Assistant Result**: The most recent answer provided by Zayn.
5. **Project/Document Summary**: Overall context if no specific snippet is active.

## Safety & Confirmation Model
- **Preview-First**: Voice commands never write directly to Obsidian or the task list. They only prepare a **Preview Card** or **Draft** for user review.
- **Manual Apply**: Writing to the vault or saving a task requires an explicit manual interaction (Apply/Confirm click) or a subsequent "Yes, do it" confirmation while the preview is visible.
- **Hands-Free Mode**: Zayn is allowed to *prepare* previews automatically in hands-free mode, but the final *write* step is always gated.

## Hands-Free Eligibility
- **Eligible**: `notes.create_preview`, `tasks.create_draft`, `obsidian.*_preview`.
- **Ineligible**: `obsidian.apply_preview`, `task.create_confirmed`, `project.memory_update`.

## Manual QA Checklist
1. [ ] Ask "Make a note from that" after an assistant answer. Confirm preview appears in Notes.
2. [ ] Select a passage and say "Add to my tasks". Confirm task draft includes passage text.
3. [ ] Say "Append to working memory". Confirm Obsidian preview targets the correct section.
4. [ ] Say "Save this quiz" during a study session. Confirm study summary is captured.
5. [ ] Confirm "Yes, do it" does not bypass confirmation without a visible preview.
6. [ ] Confirm external apps and destructive actions remain blocked.

---
*Voice Action Pack VA-2 is complete. Ready for VA-3: Voice Planning Mode.*
