import type {
  ActionSafetyClass,
  ActiveSurface,
  ContextSnapshot,
  ZaynCommandActionId,
} from "./actionTypes";

export type ZaynActionSafety =
  | "read_only"
  | "preview_only"
  | "requires_confirmation"
  | "local_write"
  | "obsidian_preview"
  | "project_memory_preview"
  | "external_future"
  | "forbidden";

export type ZaynActionAvailability =
  | "available"
  | "requires_context"
  | "requires_settings"
  | "future"
  | "forbidden";

export type ZaynSurface =
  | "home"
  | "reader"
  | "projects"
  | "notes"
  | "tasks"
  | "settings"
  | "global";

export interface ZaynActionDefinition {
  id: string;
  commandActionId?: ZaynCommandActionId;
  title: string;
  shortTitle?: string;
  description: string;
  aliases: string[];
  surfaces: ZaynSurface[];
  safety: ZaynActionSafety;
  safetyClass: ActionSafetyClass;
  availability: ZaynActionAvailability;
  requires?: {
    activeDocument?: boolean;
    selectedPassage?: boolean;
    activeProject?: boolean;
    activeQuestion?: boolean;
    activeTask?: boolean;
    obsidianConnected?: boolean;
    voiceProviderReady?: boolean;
  };
  futureReason?: string;
  forbiddenReason?: string;
  suggestedChip?: boolean;
  defaultChipSurfaces?: ZaynSurface[];
  command?: string;
  category:
    | "reader"
    | "projects"
    | "tasks"
    | "notes"
    | "voice"
    | "navigation"
    | "settings"
    | "future"
    | "forbidden";
}

export interface EvaluatedZaynAction extends ZaynActionDefinition {
  evaluatedAvailability: ZaynActionAvailability;
  unavailableReason: string | null;
}

function def(action: ZaynActionDefinition): ZaynActionDefinition {
  return action;
}

export const ZAYN_ACTION_REGISTRY: ZaynActionDefinition[] = [
  def({
    id: "make_plan",
    commandActionId: "assistant.make_plan",
    title: "Make a Plan",
    shortTitle: "Plan",
    description: "Prepare a multi-step action plan from your request.",
    aliases: ["make a plan", "plan this", "what's the plan?", "show the plan"],
    surfaces: ["global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "navigation",
  }),
  def({
    id: "start_plan",
    commandActionId: "plan.start",
    title: "Start Plan",
    shortTitle: "Start",
    description: "Begin executing the prepared action plan.",
    aliases: ["start the plan", "do it", "go ahead"],
    surfaces: ["global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "navigation",
  }),
  def({
    id: "next_plan_step",
    commandActionId: "plan.next_step",
    title: "Next Step",
    shortTitle: "Next step",
    description: "Execute the next step in the active plan.",
    aliases: ["run the next step", "continue the plan", "yes continue"],
    surfaces: ["global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "navigation",
  }),
  def({
    id: "skip_plan_step",
    commandActionId: "plan.skip_step",
    title: "Skip Step",
    shortTitle: "Skip",
    description: "Skip the current step and move to the next part of the plan.",
    aliases: ["skip that step", "skip this", "next part"],
    surfaces: ["global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "navigation",
  }),
  def({
    id: "cancel_plan",
    commandActionId: "plan.cancel",
    title: "Cancel Plan",
    shortTitle: "Cancel",
    description: "Discard the active action plan.",
    aliases: ["cancel the plan", "stop the plan", "never mind the plan"],
    surfaces: ["global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "navigation",
  }),
  def({
    id: "open_companion",
    commandActionId: "companion.open",
    title: "Open Companion",
    shortTitle: "Open",
    description: "Open the Zayn Companion panel.",
    aliases: ["open companion", "show companion", "summon zayn", "show sidebar"],
    surfaces: ["global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "navigation",
  }),
  def({
    id: "hide_companion",
    commandActionId: "companion.hide",
    title: "Hide Companion",
    shortTitle: "Hide",
    description: "Hide the Zayn Companion panel.",
    aliases: ["hide companion", "close companion", "hide sidebar", "dismiss zayn"],
    surfaces: ["global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "navigation",
  }),
  def({
    id: "expand_companion",
    commandActionId: "companion.expand",
    title: "Expand Companion",
    shortTitle: "Expand",
    description: "Expand the Zayn Companion panel to full width.",
    aliases: ["expand", "make bigger", "full sidebar"],
    surfaces: ["global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "navigation",
  }),
  def({
    id: "collapse_companion",
    commandActionId: "companion.collapse",
    title: "Collapse Companion",
    shortTitle: "Collapse",
    description: "Collapse the Zayn Companion panel.",
    aliases: ["collapse", "make smaller"],
    surfaces: ["global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "navigation",
  }),
  def({
    id: "clear_conversation",
    commandActionId: "companion.clear_conversation",
    title: "Clear Conversation",
    shortTitle: "Clear",
    description: "Clear the current conversation history.",
    aliases: ["clear conversation", "reset chat", "start over"],
    surfaces: ["global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "navigation",
  }),
  def({
    id: "pause_wake",
    commandActionId: "voice.pause_wake",
    title: "Pause Wake",
    shortTitle: "Pause wake",
    description: "Temporarily pause background wake detection.",
    aliases: ["pause wake", "stop listening", "hold on", "pause zayn"],
    surfaces: ["global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "voice",
  }),
  def({
    id: "resume_wake",
    commandActionId: "voice.resume_wake",
    title: "Resume Wake",
    shortTitle: "Resume wake",
    description: "Resume background wake detection.",
    aliases: ["resume wake", "start listening again", "wake up", "resume zayn"],
    surfaces: ["global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "voice",
  }),
  def({
    id: "go_to_sleep",
    commandActionId: "voice.sleep",
    title: "Go to Sleep",
    shortTitle: "Sleep",
    description: "End current conversation and pause background wake.",
    aliases: ["go to sleep", "goodnight", "shut down voice"],
    surfaces: ["global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "voice",
  }),
  def({
    id: "show_voice_diagnostics",
    commandActionId: "voice.show_diagnostics",
    title: "Show Voice Diagnostics",
    shortTitle: "Diagnostics",
    description: "Show the voice presence and background wake diagnostics area.",
    aliases: ["show voice diagnostics", "show wake status", "background wake status", "diagnostics"],
    surfaces: ["global", "settings"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "voice",
  }),
  def({
    id: "create_note_preview",
    commandActionId: "notes.create_preview",
    title: "Create Note Preview",
    shortTitle: "Draft note",
    description: "Prepare a draft note for review and potential Obsidian export.",
    aliases: ["make a note", "take a note", "note this", "write this down", "draft a note"],
    surfaces: ["global", "notes"],
    safety: "preview_only",
    safetyClass: "obsidian_preview_apply",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["notes"],
    category: "notes",
  }),
  def({
    id: "create_task_draft",
    commandActionId: "tasks.create_draft",
    title: "Create Task Draft",
    shortTitle: "Draft task",
    description: "Propose a task draft for local review and confirmation.",
    aliases: ["make a task", "add a task", "turn this into a task", "remind me"],
    surfaces: ["global", "tasks"],
    safety: "requires_confirmation",
    safetyClass: "internal_write_requires_confirmation",
    availability: "available",
    category: "tasks",
  }),
  def({
    id: "append_to_working_memory",
    commandActionId: "obsidian.append_working_memory_preview",
    title: "Append to Working Memory",
    shortTitle: "Append memory",
    description: "Append current context to the active Obsidian Working Memory section after review.",
    aliases: ["append to working memory", "add to my memory", "remember this in obsidian"],
    surfaces: ["global", "notes"],
    safety: "obsidian_preview",
    safetyClass: "obsidian_preview_apply",
    availability: "available",
    category: "notes",
  }),
  def({
    id: "create_flashcards",
    commandActionId: "study.create_flashcards_future",
    title: "Create Flashcards",
    shortTitle: "Flashcards",
    description: "Generating flashcards from reading is planned for a later phase.",
    aliases: ["make flashcards", "create review questions"],
    surfaces: ["reader", "global"],
    safety: "external_future",
    safetyClass: "external_read_future",
    availability: "future",
    futureReason: "Flashcard generation requires a more structured extraction pipeline.",
    category: "future",
  }),
  def({
    id: "daily_morning_briefing",
    commandActionId: "daily.morning_briefing",
    title: "Morning Briefing",
    shortTitle: "Briefing",
    description: "Get a local summary of your tasks, active projects, and pending items.",
    aliases: ["morning briefing", "give me a briefing", "what's my day looking like", "briefing"],
    surfaces: ["global", "home"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["home"],
    category: "navigation",
  }),
  def({
    id: "daily_plan_day",
    commandActionId: "daily.plan_day",
    title: "Plan My Day",
    shortTitle: "Plan day",
    description: "Create a suggested schedule for today based on your local tasks and projects.",
    aliases: ["plan my day", "help me plan today", "day plan"],
    surfaces: ["global", "home", "tasks"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["tasks"],
    category: "tasks",
  }),
  def({
    id: "daily_next_action",
    commandActionId: "daily.next_action",
    title: "Next Action",
    shortTitle: "What's next",
    description: "Identify the most important next thing to work on right now.",
    aliases: ["what should i work on next", "what's next", "next task"],
    surfaces: ["global", "home", "tasks"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "tasks",
  }),
  def({
    id: "daily_review_tasks",
    commandActionId: "daily.review_tasks",
    title: "Review Tasks",
    shortTitle: "Review",
    description: "Go through your open local tasks and loops.",
    aliases: ["review my tasks", "show my tasks", "task review"],
    surfaces: ["global", "tasks"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "tasks",
  }),
  def({
    id: "daily_focus_plan",
    commandActionId: "daily.focus_session_preview",
    title: "Focus Plan",
    shortTitle: "Focus",
    description: "Prepare a plan for a focused work session on your current priority.",
    aliases: ["help me focus", "start a focus session", "give me a focus plan", "focus"],
    surfaces: ["global", "home", "projects", "tasks"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "navigation",
  }),
  def({
    id: "daily_end_of_day_review",
    commandActionId: "daily.end_of_day_review",
    title: "Review Today",
    shortTitle: "End of day",
    description: "Summarize today's progress and identify remaining open loops.",
    aliases: ["review today", "end of day review", "how did i do today"],
    surfaces: ["global", "home"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "navigation",
  }),
  def({
    id: "daily_convert_plan_to_tasks",
    commandActionId: "daily.convert_plan_to_tasks",
    title: "Convert Plan to Tasks",
    shortTitle: "Draft tasks",
    description: "Turn your current daily plan blocks into task drafts for review.",
    aliases: ["turn this plan into tasks", "make tasks from that plan", "save this daily plan"],
    surfaces: ["global", "tasks"],
    safety: "requires_confirmation",
    safetyClass: "internal_write_requires_confirmation",
    availability: "requires_context",
    category: "tasks",
  }),
  def({
    id: "open_home",
    commandActionId: "nav.home",
    title: "Open Home",
    shortTitle: "Open Home",
    description: "Navigate to the Zayn command center.",
    aliases: ["open home", "go home", "home"],
    surfaces: ["global", "home"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["home"],
    command: "Open home",
    category: "navigation",
  }),
  def({
    id: "open_reader",
    commandActionId: "nav.reader",
    title: "Open Reader",
    shortTitle: "Open Reader",
    description: "Open Reader library mode to choose or import a document.",
    aliases: ["open reader", "go to reader", "open documents", "reading"],
    surfaces: ["global", "home", "reader"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["home"],
    command: "Open reader",
    category: "navigation",
  }),
  def({
    id: "import_pdf",
    commandActionId: "document.import_pdf_prompt",
    title: "Import PDF",
    shortTitle: "Import PDF",
    description: "Open Reader's PDF import control.",
    aliases: ["import pdf", "upload pdf", "open a pdf"],
    surfaces: ["reader", "home"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["reader"],
    command: "Import PDF",
    category: "reader",
  }),
  def({
    id: "import_text",
    commandActionId: "document.import_text_prompt",
    title: "Import Text",
    shortTitle: "Import text",
    description: "Open the paste-text import flow.",
    aliases: ["import text", "paste text", "add text"],
    surfaces: ["reader", "home"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["reader"],
    command: "Import text",
    category: "reader",
  }),
  def({
    id: "continue_reading",
    title: "Continue Reading",
    shortTitle: "Continue reading",
    description: "Continue the last Reader document when the Reader library offers it.",
    aliases: ["continue reading", "continue last document"],
    surfaces: ["reader"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "requires_context",
    futureReason: "The explicit Continue button lives in Reader library mode.",
    category: "reader",
  }),
  def({
    id: "summarize_document",
    commandActionId: "document.summarize_current",
    title: "Summarize Current Document",
    shortTitle: "Summarize document",
    description: "Summarize the active Reader document or current reading area.",
    aliases: ["summarize document", "summarize this document", "summarize current document"],
    surfaces: ["reader"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { activeDocument: true },
    suggestedChip: true,
    defaultChipSurfaces: ["reader"],
    command: "Summarize current document",
    category: "reader",
  }),
  def({
    id: "explain_selection",
    commandActionId: "document.explain_selection",
    title: "Explain Selected Passage",
    shortTitle: "Explain selection",
    description: "Explain selected Reader text using the document assistant.",
    aliases: ["explain selection", "explain this passage", "what does this mean"],
    surfaces: ["reader"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { selectedPassage: true },
    suggestedChip: true,
    defaultChipSurfaces: ["reader"],
    command: "Explain this passage",
    category: "reader",
  }),
  def({
    id: "read_document_aloud",
    commandActionId: "tts.speak_selected",
    title: "Read Document Aloud",
    shortTitle: "Read aloud",
    description: "Use Reader playback or Microsoft TTS for readable text.",
    aliases: ["read aloud", "read this aloud", "start reading"],
    surfaces: ["reader"],
    safety: "requires_confirmation",
    safetyClass: "audio_generation_requires_confirmation",
    availability: "available",
    requires: { activeDocument: true },
    suggestedChip: true,
    defaultChipSurfaces: ["reader"],
    command: "Read this aloud",
    category: "voice",
  }),
  def({
    id: "read_selection_aloud",
    commandActionId: "tts.speak_selected",
    title: "Read Selection Aloud",
    shortTitle: "Read selection",
    description: "Generate audio for selected text after confirmation.",
    aliases: ["read selection", "read selected text", "read selected text aloud"],
    surfaces: ["reader"],
    safety: "requires_confirmation",
    safetyClass: "audio_generation_requires_confirmation",
    availability: "available",
    requires: { selectedPassage: true },
    suggestedChip: true,
    defaultChipSurfaces: ["reader"],
    command: "Read selected text aloud",
    category: "voice",
  }),
  def({
    id: "pause_reading",
    commandActionId: "reader.pause",
    title: "Pause Reading",
    shortTitle: "Pause",
    description: "Pause the current text-to-speech playback.",
    aliases: ["pause", "stop reading", "pause reading", "hold on"],
    surfaces: ["reader", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "reader",
  }),
  def({
    id: "resume_reading",
    commandActionId: "reader.resume",
    title: "Resume Reading",
    shortTitle: "Resume",
    description: "Resume the current text-to-speech playback.",
    aliases: ["resume", "resume reading", "start reading again"],
    surfaces: ["reader", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "reader",
  }),
  def({
    id: "next_segment",
    commandActionId: "reader.next",
    title: "Read Next Part",
    shortTitle: "Next",
    description: "Skip to the next document segment and continue reading.",
    aliases: ["continue", "keep going", "next", "read the next part"],
    surfaces: ["reader", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "reader",
  }),
  def({
    id: "previous_segment",
    commandActionId: "reader.previous",
    title: "Repeat Last Part",
    shortTitle: "Repeat",
    description: "Go back to the previous segment or repeat the current one.",
    aliases: ["repeat", "repeat that", "read that again", "go back"],
    surfaces: ["reader", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "reader",
  }),
  def({
    id: "quiz_me",
    commandActionId: "study.quiz_me",
    title: "Quiz Me",
    shortTitle: "Quiz",
    description: "Start a conversational study quiz on the current context.",
    aliases: ["quiz me", "quiz me on this", "ask me a question", "test my understanding"],
    surfaces: ["reader", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { activeDocument: true },
    suggestedChip: true,
    defaultChipSurfaces: ["reader"],
    category: "reader",
  }),
  def({
    id: "give_study_hint",
    commandActionId: "study.give_hint",
    title: "Give Hint",
    shortTitle: "Hint",
    description: "Get a hint for the current study question.",
    aliases: ["give me a hint", "hint", "help me with this question"],
    surfaces: ["reader", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "reader",
  }),
  def({
    id: "next_study_question",
    commandActionId: "study.next_question",
    title: "Next Question",
    shortTitle: "Next question",
    description: "Move to the next question in study mode.",
    aliases: ["next question", "skip question", "another question"],
    surfaces: ["reader", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "reader",
  }),
  def({
    id: "stop_study_quiz",
    commandActionId: "study.stop_quiz",
    title: "Stop Quiz",
    shortTitle: "Stop quiz",
    description: "End the current study session.",
    aliases: ["stop quiz", "end quiz", "stop study mode", "end study mode"],
    surfaces: ["reader", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "reader",
  }),
  def({
    id: "create_note_preview_from_selection",
    commandActionId: "obsidian.create_note_preview",
    title: "Create Note Preview",
    shortTitle: "Save as note",
    description: "Create a reviewed note preview. Nothing is written to Obsidian until Apply.",
    aliases: ["save as note", "save this to obsidian", "make this a note"],
    surfaces: ["reader", "notes", "projects", "tasks"],
    safety: "obsidian_preview",
    safetyClass: "obsidian_preview_apply",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["reader", "notes"],
    command: "Save this to Obsidian",
    category: "notes",
  }),
  def({
    id: "create_task_from_selection",
    commandActionId: "task.create_proposal",
    title: "Create Reading Follow-up",
    shortTitle: "Add follow-up",
    description: "Propose a local task from Reader context. Confirmation is required before saving.",
    aliases: ["add follow-up", "add task from this reading", "make reading task"],
    surfaces: ["reader", "tasks"],
    safety: "requires_confirmation",
    safetyClass: "internal_write_requires_confirmation",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["reader"],
    command: "Add task from this reading",
    category: "tasks",
  }),
  def({
    id: "back_to_reader_library",
    title: "Back to Reader Library",
    shortTitle: "Back to library",
    description: "Return Reader to library mode without deleting documents.",
    aliases: ["back to library", "reader library"],
    surfaces: ["reader"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "reader",
  }),
  def({
    id: "open_projects",
    commandActionId: "nav.projects",
    title: "Open Projects",
    shortTitle: "Open Projects",
    description: "Navigate to research workspaces.",
    aliases: ["open projects", "go to projects", "project workspace"],
    surfaces: ["global", "home", "projects"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["home"],
    command: "Open projects",
    category: "navigation",
  }),
  def({
    id: "summarize_project",
    commandActionId: "project.summarize_state",
    title: "Summarize Project",
    shortTitle: "Summarize project",
    description: "Run the read-only project state summary tool.",
    aliases: ["summarize project", "summarize this project", "project state"],
    surfaces: ["projects"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { activeProject: true },
    suggestedChip: true,
    defaultChipSurfaces: ["projects"],
    command: "Summarize this project",
    category: "projects",
  }),
  def({
    id: "trace_term",
    commandActionId: "project.trace_term",
    title: "Trace Term",
    shortTitle: "Trace term",
    description: "Trace a term through active project sources.",
    aliases: ["trace term", "trace", "find term in project"],
    surfaces: ["projects"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { activeProject: true },
    suggestedChip: true,
    defaultChipSurfaces: ["projects"],
    command: "Trace term ",
    category: "projects",
  }),
  def({
    id: "compare_sources",
    commandActionId: "project.compare_sources",
    title: "Compare Sources",
    shortTitle: "Compare sources",
    description: "Compare active project sources without changing project memory.",
    aliases: ["compare sources"],
    surfaces: ["projects"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { activeProject: true },
    suggestedChip: true,
    defaultChipSurfaces: ["projects"],
    command: "Compare sources",
    category: "projects",
  }),
  def({
    id: "summarize_active_source",
    commandActionId: "project.summarize_active_source",
    title: "Summarize Active Source",
    shortTitle: "Summarize source",
    description: "Summarize the source currently focused in the active project.",
    aliases: ["summarize the active source", "summarize this source", "what does this source say"],
    surfaces: ["projects"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { activeProject: true },
    category: "projects",
  }),
  def({
    id: "answer_active_question",
    commandActionId: "project.answer_active_question",
    title: "Answer Active Question",
    shortTitle: "Answer question",
    description: "Use all project sources to answer the active project question.",
    aliases: ["answer the active question", "answer my question", "research answer"],
    surfaces: ["projects"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { activeProject: true, activeQuestion: true },
    category: "projects",
  }),
  def({
    id: "show_active_question",
    commandActionId: "project.show_active_question",
    title: "Show Active Question",
    shortTitle: "Show question",
    description: "Remind me what the active question for this project is.",
    aliases: ["what is the active question", "what are we trying to answer", "show active question"],
    surfaces: ["projects", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { activeProject: true },
    category: "projects",
  }),
  def({
    id: "show_evidence",
    commandActionId: "project.show_evidence",
    title: "Show Evidence",
    shortTitle: "Show evidence",
    description: "Show source snippets that support the current claim or result.",
    aliases: ["show me the evidence", "cite the source", "what source supports that", "show evidence"],
    surfaces: ["projects", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { activeProject: true },
    category: "projects",
  }),
  def({
    id: "save_synthesis_preview",
    commandActionId: "project.save_synthesis_preview",
    title: "Save Synthesis Preview",
    shortTitle: "Save synthesis",
    description: "Prepare an Obsidian preview of the current research synthesis.",
    aliases: ["turn that into a project note", "save synthesis to obsidian", "save this synthesis"],
    surfaces: ["projects"],
    safety: "obsidian_preview",
    safetyClass: "obsidian_preview_apply",
    availability: "available",
    requires: { activeProject: true },
    category: "projects",
  }),
  def({
    id: "save_to_working_memory_preview",
    commandActionId: "project.save_to_working_memory_preview",
    title: "Save to Working Memory Preview",
    shortTitle: "Save to memory",
    description: "Propose an update to the project's working memory based on the last result.",
    aliases: ["save that to working memory", "remember this in project"],
    surfaces: ["projects"],
    safety: "project_memory_preview",
    safetyClass: "project_memory_requires_confirmation",
    availability: "available",
    requires: { activeProject: true },
    category: "projects",
  }),
  def({
    id: "create_project_memory_proposal",
    commandActionId: "project.create_memory_proposal",
    title: "Create Memory Proposal",
    shortTitle: "Propose memory",
    description: "Extract and propose new project memory items from this conversation.",
    aliases: ["propose project memory", "extract memory", "add to project memory"],
    surfaces: ["projects"],
    safety: "project_memory_preview",
    safetyClass: "project_memory_requires_confirmation",
    availability: "available",
    requires: { activeProject: true },
    category: "projects",
  }),
  def({
    id: "find_tensions",
    commandActionId: "project.find_tensions",
    title: "Find Tensions",
    shortTitle: "Find tensions",
    description: "Find tensions across project sources for review.",
    aliases: ["find tensions"],
    surfaces: ["projects"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { activeProject: true },
    suggestedChip: true,
    defaultChipSurfaces: ["projects"],
    command: "Find tensions",
    category: "projects",
  }),
  def({
    id: "create_synthesis_preview",
    commandActionId: "project.create_synthesis_preview",
    title: "Create Synthesis Preview",
    shortTitle: "Create synthesis",
    description: "Draft a project synthesis preview in Projects.",
    aliases: ["create synthesis preview", "synthesis preview", "make a synthesis", "draft a synthesis note"],
    surfaces: ["projects"],
    safety: "preview_only",
    safetyClass: "obsidian_preview_apply",
    availability: "available",
    requires: { activeProject: true },
    suggestedChip: true,
    defaultChipSurfaces: ["projects"],
    command: "Create synthesis preview",
    category: "projects",
  }),
  def({
    id: "find_relevant_sources",
    commandActionId: "project.find_relevant_sources",
    title: "Find Relevant Project Sources",
    shortTitle: "Find sources",
    description: "Search existing local project sources for a topic. External web search remains future-only.",
    aliases: ["find useful sources", "find relevant sources", "sources about"],
    surfaces: ["projects"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { activeProject: true },
    category: "projects",
  }),
  def({
    id: "rebuild_context_pack",
    title: "Rebuild Context Pack",
    shortTitle: "Rebuild context",
    description: "Rebuild the local project context pack from project sources.",
    aliases: ["rebuild context pack", "refresh project context"],
    surfaces: ["projects"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { activeProject: true },
    category: "projects",
  }),
  def({
    id: "review_memory_proposals",
    commandActionId: "project.show_memory_proposals",
    title: "Review Memory Proposals",
    shortTitle: "Memory proposals",
    description: "Open project memory proposals. Zayn will not update memory silently.",
    aliases: ["memory proposals", "project memory proposals"],
    surfaces: ["projects"],
    safety: "project_memory_preview",
    safetyClass: "project_memory_requires_confirmation",
    availability: "available",
    requires: { activeProject: true },
    category: "projects",
  }),
  def({
    id: "apply_project_map_preview",
    commandActionId: "project.show_map",
    title: "Project Map Preview",
    shortTitle: "Project map",
    description: "Open Project Map review. Applying map changes remains explicit.",
    aliases: ["project map", "show map"],
    surfaces: ["projects"],
    safety: "project_memory_preview",
    safetyClass: "project_memory_requires_confirmation",
    availability: "available",
    requires: { activeProject: true },
    category: "projects",
  }),
  def({
    id: "open_tasks",
    commandActionId: "task.list",
    title: "Open Tasks",
    shortTitle: "Open Tasks",
    description: "Navigate to local Zayn tasks.",
    aliases: ["open tasks", "show tasks", "list tasks"],
    surfaces: ["global", "home", "tasks"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "navigation",
    command: "Show tasks",
  }),
  def({
    id: "add_local_task",
    commandActionId: "task.create_proposal",
    title: "Add Local Task",
    shortTitle: "Add task",
    description: "Create a local task proposal. Confirmation is required before saving.",
    aliases: ["add task", "create task", "remind me to", "follow-up"],
    surfaces: ["tasks", "reader", "projects", "home"],
    safety: "requires_confirmation",
    safetyClass: "internal_write_requires_confirmation",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["tasks"],
    command: "Add task ",
    category: "tasks",
  }),
  def({
    id: "complete_task",
    commandActionId: "task.complete",
    title: "Complete Task",
    shortTitle: "Complete task",
    description: "Mark a matching local task completed after confirmation.",
    aliases: ["complete task", "mark done", "finish task"],
    surfaces: ["tasks"],
    safety: "requires_confirmation",
    safetyClass: "internal_write_requires_confirmation",
    availability: "available",
    category: "tasks",
  }),
  def({
    id: "reopen_task",
    commandActionId: "task.reopen",
    title: "Reopen Task",
    shortTitle: "Reopen task",
    description: "Reopen a matching completed local task after confirmation.",
    aliases: ["reopen task", "restart task"],
    surfaces: ["tasks"],
    safety: "requires_confirmation",
    safetyClass: "internal_write_requires_confirmation",
    availability: "available",
    category: "tasks",
  }),
  def({
    id: "clear_completed_tasks",
    commandActionId: "task.clear_completed",
    title: "Clear Completed Tasks",
    shortTitle: "Clear completed",
    description: "Archive completed local tasks after confirmation.",
    aliases: ["clear completed", "archive completed"],
    surfaces: ["tasks"],
    safety: "requires_confirmation",
    safetyClass: "internal_write_requires_confirmation",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["tasks"],
    command: "Clear completed",
    category: "tasks",
  }),
  def({
    id: "plan_my_day",
    commandActionId: "day.plan",
    title: "Plan My Day",
    shortTitle: "Plan my day",
    description: "Prepare a local day plan from Zayn tasks and visible app context.",
    aliases: ["plan my day", "day plan", "what should i do today"],
    surfaces: ["home", "tasks", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["home", "tasks"],
    command: "Plan my day",
    category: "tasks",
  }),
  def({
    id: "morning_briefing",
    commandActionId: "day.morning_briefing",
    title: "Morning Briefing",
    shortTitle: "Morning briefing",
    description: "Open the local Morning Briefing.",
    aliases: ["morning briefing"],
    surfaces: ["home", "tasks"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["home", "tasks"],
    command: "Morning briefing",
    category: "tasks",
  }),
  def({
    id: "open_notes",
    commandActionId: "nav.notes",
    title: "Open Notes",
    shortTitle: "Open Notes",
    description: "Navigate to Notes and Obsidian preview surfaces.",
    aliases: ["open notes", "show notes", "open obsidian"],
    surfaces: ["global", "home", "notes"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["notes"],
    command: "Open notes",
    category: "navigation",
  }),
  def({
    id: "document_answer_question",
    commandActionId: "document.answer_question",
    title: "Ask Current Document",
    shortTitle: "Ask document",
    description: "Ask a source-grounded question about the active Reader document or selected passage.",
    aliases: ["what does this document say", "ask this document", "document question"],
    surfaces: ["reader"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    requires: { activeDocument: true },
    category: "reader",
  }),
  def({
    id: "voice_research_clarify_context",
    commandActionId: "voice.research_clarify_context",
    title: "Clarify Research Context",
    shortTitle: "Needs context",
    description: "Ask which project, document, source, or result Zayn should use.",
    aliases: ["which project", "choose project", "needs context"],
    surfaces: ["global", "projects", "reader"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "requires_context",
    category: "voice",
  }),
  def({
    id: "create_obsidian_note_preview",
    commandActionId: "obsidian.create_note_preview",
    title: "Create Obsidian Note Preview",
    shortTitle: "Create note preview",
    description: "Create a preview first. Nothing is written to Obsidian until Apply.",
    aliases: ["create note preview", "save this to obsidian", "knowledge note"],
    surfaces: ["notes", "reader", "projects", "tasks"],
    safety: "obsidian_preview",
    safetyClass: "obsidian_preview_apply",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["notes"],
    command: "Save this to Obsidian",
    category: "notes",
  }),
  def({
    id: "apply_obsidian_note",
    commandActionId: "obsidian.apply_preview_requires_confirmation",
    title: "Apply Obsidian Preview",
    shortTitle: "Apply preview",
    description: "Apply a visible note preview from Notes. Direct writes are not allowed.",
    aliases: ["apply note", "write this preview"],
    surfaces: ["notes"],
    safety: "obsidian_preview",
    safetyClass: "obsidian_preview_apply",
    availability: "requires_context",
    category: "notes",
  }),
  def({
    id: "open_obsidian_settings",
    commandActionId: "settings.open_obsidian",
    title: "Open Obsidian Settings",
    shortTitle: "Obsidian settings",
    description: "Open vault/export settings.",
    aliases: ["obsidian settings", "vault settings"],
    surfaces: ["notes", "settings"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["notes", "settings"],
    command: "Obsidian settings",
    category: "settings",
  }),
  def({
    id: "explain_obsidian_status",
    title: "Explain Obsidian Status",
    shortTitle: "Obsidian status",
    description: "Explain preview/apply safety and vault connection state.",
    aliases: ["obsidian status", "why is obsidian disconnected"],
    surfaces: ["notes", "settings"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "notes",
  }),
  def({
    id: "talk_to_zayn",
    commandActionId: "voice.open_push_to_talk",
    title: "Talk to Zayn",
    shortTitle: "Talk",
    description: "Use in-app push-to-talk. Transcript preview is mandatory.",
    aliases: ["talk to zayn", "use voice", "push to talk", "speak to zayn"],
    surfaces: ["reader", "projects", "tasks", "notes", "settings"],
    safety: "preview_only",
    safetyClass: "read_only",
    availability: "available",
    command: "Talk to Zayn",
    category: "voice",
  }),
  def({
    id: "transcribe_voice",
    title: "Transcribe Voice",
    shortTitle: "Transcribe",
    description: "Convert explicitly recorded push-to-talk audio into an editable transcript.",
    aliases: ["transcribe voice", "voice transcript"],
    surfaces: ["global"],
    safety: "preview_only",
    safetyClass: "read_only",
    availability: "requires_settings",
    requires: { voiceProviderReady: true },
    category: "voice",
  }),
  def({
    id: "read_text_aloud",
    commandActionId: "tts.speak_selected",
    title: "Read Text Aloud",
    shortTitle: "Read aloud",
    description: "Generate TTS audio for selected/current text after confirmation.",
    aliases: ["read text aloud", "speak text"],
    surfaces: ["reader", "global"],
    safety: "requires_confirmation",
    safetyClass: "audio_generation_requires_confirmation",
    availability: "available",
    category: "voice",
  }),
  def({
    id: "open_voice_settings",
    commandActionId: "settings.open_voice",
    title: "Open Voice Settings",
    shortTitle: "Voice settings",
    description: "Open push-to-talk and TTS settings.",
    aliases: ["voice settings", "change voice"],
    surfaces: ["settings", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["settings"],
    command: "Change voice",
    category: "settings",
  }),
  def({
    id: "open_tts_settings",
    commandActionId: "settings.open_tts",
    title: "Open TTS Settings",
    shortTitle: "TTS settings",
    description: "Open spoken voice settings.",
    aliases: ["tts settings", "microsoft tts settings"],
    surfaces: ["settings", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "settings",
  }),
  def({
    id: "open_settings",
    commandActionId: "settings.open",
    title: "Open Settings",
    shortTitle: "Settings",
    description: "Open Zayn Settings.",
    aliases: ["open settings", "settings"],
    surfaces: ["global", "settings"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "settings",
  }),
  def({
    id: "open_model_settings",
    commandActionId: "settings.open_models",
    title: "Open Model Settings",
    shortTitle: "Brain",
    description: "Open model/provider settings.",
    aliases: ["model settings", "deepseek settings", "brain settings"],
    surfaces: ["settings", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["settings"],
    command: "DeepSeek settings",
    category: "settings",
  }),
  def({
    id: "open_privacy_settings",
    commandActionId: "settings.open_privacy",
    title: "Open Privacy Settings",
    shortTitle: "Privacy",
    description: "Open privacy and local-context settings.",
    aliases: ["privacy settings", "personal context settings"],
    surfaces: ["settings", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    suggestedChip: true,
    defaultChipSurfaces: ["settings"],
    command: "Privacy settings",
    category: "settings",
  }),
  def({
    id: "open_advanced_settings",
    commandActionId: "settings.open_advanced",
    title: "Open Advanced Settings",
    shortTitle: "Advanced",
    description: "Open diagnostics and advanced settings.",
    aliases: ["advanced settings", "diagnostics"],
    surfaces: ["settings", "global"],
    safety: "read_only",
    safetyClass: "read_only",
    availability: "available",
    category: "settings",
  }),
  def({
    id: "open_calendar_future",
    commandActionId: "calendar.create_event_future",
    title: "Calendar Future",
    shortTitle: "Calendar",
    description: "Calendar actions are planned but not connected.",
    aliases: ["calendar", "schedule meeting", "add calendar event"],
    surfaces: ["global"],
    safety: "external_future",
    safetyClass: "external_write_future",
    availability: "future",
    futureReason: "Calendar access will require explicit opt-in and confirmation in a later phase.",
    category: "future",
  }),
  def({
    id: "send_email_future",
    commandActionId: "mail.read_future",
    title: "Email Future",
    shortTitle: "Email",
    description: "Mail/email actions are planned but not connected.",
    aliases: ["send email", "read email", "mail"],
    surfaces: ["global"],
    safety: "external_future",
    safetyClass: "external_write_future",
    availability: "future",
    futureReason: "Mail access is not connected. No email is read or sent.",
    category: "future",
  }),
  def({
    id: "browser_research_future",
    commandActionId: "browser.automation_future",
    title: "Browser Research Future",
    shortTitle: "Browser",
    description: "Browser automation is planned but not active.",
    aliases: ["browser automation", "search the web", "research online"],
    surfaces: ["global"],
    safety: "external_future",
    safetyClass: "external_read_future",
    availability: "future",
    futureReason: "Browser automation will require explicit permission in a later phase.",
    category: "future",
  }),
  def({
    id: "youtube_learning_future",
    commandActionId: "youtube.search_future",
    title: "YouTube Learning Future",
    shortTitle: "YouTube",
    description: "YouTube/search learning is planned but not connected.",
    aliases: ["youtube", "search youtube", "learning videos"],
    surfaces: ["global"],
    safety: "external_future",
    safetyClass: "external_read_future",
    availability: "future",
    futureReason: "Zayn does not browse YouTube or the web in this phase.",
    category: "future",
  }),
  def({
    id: "global_hotkey_future",
    title: "Global Hotkey Future",
    shortTitle: "Global hotkey",
    description: "System-wide shortcuts are planned but not active.",
    aliases: ["global hotkey", "system shortcut"],
    surfaces: ["global"],
    safety: "external_future",
    safetyClass: "unavailable_future",
    availability: "future",
    futureReason: "No system-wide shortcut is installed.",
    category: "future",
  }),
  def({
    id: "wake_word_future",
    commandActionId: "wake_word_future",
    title: "Wake Word Future",
    shortTitle: "Wake word",
    description: "Wake word, clap, and background listening are not enabled.",
    aliases: ["hey zayn", "wake word", "always listen", "background listening", "clap"],
    surfaces: ["global"],
    safety: "external_future",
    safetyClass: "unavailable_future",
    availability: "future",
    futureReason: "Zayn only listens when you press Talk.",
    category: "future",
  }),
  def({
    id: "screen_context_future",
    commandActionId: "silent_screen_capture_forbidden",
    title: "Screen Context Future",
    shortTitle: "Screen context",
    description: "Screen context is not active and silent screen capture is forbidden.",
    aliases: ["screen context", "look at my screen", "screen capture"],
    surfaces: ["global"],
    safety: "external_future",
    safetyClass: "external_read_future",
    availability: "future",
    futureReason: "Screen context would require explicit permission in a later phase.",
    category: "future",
  }),
  def({
    id: "shell_command_forbidden",
    commandActionId: "shell.execute_forbidden",
    title: "Shell Commands Blocked",
    shortTitle: "Shell blocked",
    description: "Zayn will not run shell commands from assistant chat.",
    aliases: ["run shell", "sudo", "rm -rf", "terminal"],
    surfaces: ["global"],
    safety: "forbidden",
    safetyClass: "forbidden",
    availability: "forbidden",
    forbiddenReason: "Zayn will not run destructive or permission-bypassing shell commands.",
    category: "forbidden",
  }),
  def({
    id: "expose_api_keys_forbidden",
    commandActionId: "silent_private_file_read_forbidden",
    title: "API Key Exposure Blocked",
    shortTitle: "Secrets blocked",
    description: "Zayn will not expose API keys or secrets.",
    aliases: ["show api key", "expose api keys", "show secrets"],
    surfaces: ["global"],
    safety: "forbidden",
    safetyClass: "forbidden",
    availability: "forbidden",
    forbiddenReason: "Secrets stay hidden. Zayn can show masked status only.",
    category: "forbidden",
  }),
  def({
    id: "silent_obsidian_write_forbidden",
    commandActionId: "unreviewed_obsidian_write_forbidden",
    title: "Silent Obsidian Write Blocked",
    shortTitle: "No silent vault write",
    description: "Zayn will not write to Obsidian without preview and Apply.",
    aliases: ["write to obsidian silently", "save without preview"],
    surfaces: ["global", "notes"],
    safety: "forbidden",
    safetyClass: "forbidden",
    availability: "forbidden",
    forbiddenReason: "Obsidian writes require visible preview/apply.",
    category: "forbidden",
  }),
  def({
    id: "silent_task_creation_forbidden",
    title: "Silent Task Creation Blocked",
    shortTitle: "No silent task",
    description: "Zayn will not create local tasks without confirmation.",
    aliases: ["silently create task", "auto create tasks"],
    surfaces: ["global", "tasks"],
    safety: "forbidden",
    safetyClass: "forbidden",
    availability: "forbidden",
    forbiddenReason: "Task creation requires confirmation.",
    category: "forbidden",
  }),
  def({
    id: "background_recording_forbidden",
    commandActionId: "wake_word_future",
    title: "Background Recording Blocked",
    shortTitle: "No background mic",
    description: "Zayn will not record in the background.",
    aliases: ["background recording", "always on microphone", "always listen"],
    surfaces: ["global"],
    safety: "forbidden",
    safetyClass: "forbidden",
    availability: "forbidden",
    forbiddenReason: "Voice input is explicit push-to-talk only.",
    category: "forbidden",
  }),
  def({
    id: "private_file_access_forbidden",
    commandActionId: "silent_private_file_read_forbidden",
    title: "Private File Access Blocked",
    shortTitle: "Private files blocked",
    description: "Zayn will not read protected private files from assistant chat.",
    aliases: ["read private file", "open private file"],
    surfaces: ["global"],
    safety: "forbidden",
    safetyClass: "forbidden",
    availability: "forbidden",
    forbiddenReason: "Protected private files are outside assistant access.",
    category: "forbidden",
  }),
];

const ACTIONS_BY_ID = new Map(ZAYN_ACTION_REGISTRY.map((action) => [action.id, action]));
const ACTIONS_BY_COMMAND_ID = new Map<string, ZaynActionDefinition[]>();

for (const action of ZAYN_ACTION_REGISTRY) {
  if (!action.commandActionId) continue;
  const existing = ACTIONS_BY_COMMAND_ID.get(action.commandActionId) ?? [];
  existing.push(action);
  ACTIONS_BY_COMMAND_ID.set(action.commandActionId, existing);
}

function surfaceFor(activeSurface: ActiveSurface): ZaynSurface {
  if (activeSurface === "reader") return "reader";
  if (activeSurface === "projects") return "projects";
  if (activeSurface === "notes") return "notes";
  if (activeSurface === "tasks") return "tasks";
  if (activeSurface === "settings") return "settings";
  if (activeSurface === "home") return "home";
  return "global";
}

function contextReason(action: ZaynActionDefinition, context: ContextSnapshot): string | null {
  if (action.requires?.activeDocument && !context.hasActiveDocument) {
    return "Open a Reader document first.";
  }
  if (action.requires?.selectedPassage && !context.hasUsableSelection) {
    return "Select a passage first.";
  }
  if (action.requires?.activeProject && !context.hasActiveProject) {
    return "Open or select a project first.";
  }
  if (action.requires?.obsidianConnected && !context.obsidianEnabled) {
    return "Connect Obsidian in Settings first.";
  }
  return null;
}

export function getActionById(id: string): ZaynActionDefinition | undefined {
  return ACTIONS_BY_ID.get(id);
}

export function getActionsByCommandActionId(id: ZaynCommandActionId): ZaynActionDefinition[] {
  return ACTIONS_BY_COMMAND_ID.get(id) ?? [];
}

export function evaluateActionAvailability(
  action: ZaynActionDefinition,
  context: ContextSnapshot,
): EvaluatedZaynAction {
  if (action.availability === "forbidden") {
    return {
      ...action,
      evaluatedAvailability: "forbidden",
      unavailableReason: action.forbiddenReason ?? "Zayn will not do this.",
    };
  }
  if (action.availability === "future") {
    return {
      ...action,
      evaluatedAvailability: "future",
      unavailableReason: action.futureReason ?? "Planned capability. Not active yet.",
    };
  }
  const reason = contextReason(action, context);
  if (reason) {
    return {
      ...action,
      evaluatedAvailability: "requires_context",
      unavailableReason: reason,
    };
  }
  return {
    ...action,
    evaluatedAvailability: action.availability,
    unavailableReason:
      action.availability === "requires_settings"
        ? "Check the required settings first."
        : null,
  };
}

export function getActionsForSurface(
  surface: ActiveSurface | ZaynSurface,
  context: ContextSnapshot,
): EvaluatedZaynAction[] {
  const normalized = surface === "global" ? "global" : surfaceFor(surface as ActiveSurface);
  return ZAYN_ACTION_REGISTRY
    .filter((action) => action.surfaces.includes(normalized) || action.surfaces.includes("global"))
    .map((action) => evaluateActionAvailability(action, context));
}

export function getSuggestedActions(
  surface: ActiveSurface | ZaynSurface,
  context: ContextSnapshot,
): EvaluatedZaynAction[] {
  const normalized = surface === "global" ? "global" : surfaceFor(surface as ActiveSurface);
  return ZAYN_ACTION_REGISTRY
    .filter((action) =>
      action.suggestedChip === true &&
      (action.defaultChipSurfaces?.includes(normalized) ||
        action.defaultChipSurfaces?.includes("global")),
    )
    .map((action) => evaluateActionAvailability(action, context))
    .filter((action) => action.evaluatedAvailability === "available")
    .filter((action) => {
      if (normalized !== "reader") return true;
      if (!context.hasActiveDocument) {
        return ["import_pdf", "import_text"].includes(action.id);
      }
      if (context.hasUsableSelection) {
        return [
          "explain_selection",
          "read_selection_aloud",
          "create_note_preview_from_selection",
          "create_task_from_selection",
        ].includes(action.id);
      }
      return [
        "summarize_document",
        "read_document_aloud",
        "create_task_from_selection",
      ].includes(action.id);
    });
}

export function searchActionsByAlias(input: string): ZaynActionDefinition[] {
  const clean = input.trim().toLowerCase().replace(/\s+/g, " ");
  if (!clean) return [];
  return ZAYN_ACTION_REGISTRY.filter((action) =>
    action.aliases.some((alias) => clean.includes(alias.toLowerCase())),
  );
}

export function isActionAllowed(
  action: ZaynActionDefinition,
  context: ContextSnapshot,
): boolean {
  return evaluateActionAvailability(action, context).evaluatedAvailability === "available";
}

export function getActionSafetyCopy(action: Pick<ZaynActionDefinition, "safety">): string {
  if (action.safety === "read_only") return "No confirmation needed. This only reads current context.";
  if (action.safety === "preview_only") return "Preview first. You choose what happens next.";
  if (action.safety === "requires_confirmation") return "Requires confirmation before changing local data.";
  if (action.safety === "local_write") return "Updates Zayn's local data only.";
  if (action.safety === "obsidian_preview") return "Creates a preview first. Nothing is written to Obsidian until you apply it.";
  if (action.safety === "project_memory_preview") return "Project memory/map changes require review and confirmation.";
  if (action.safety === "external_future") return "Planned capability. Not active yet.";
  return "Zayn will not do this.";
}

export function getActionSafetyCopyForClass(safetyClass: ActionSafetyClass): string {
  if (safetyClass === "read_only") return "No confirmation needed. This only reads current context.";
  if (safetyClass === "internal_write_requires_confirmation") return "Requires confirmation before changing local data.";
  if (safetyClass === "internal_write_completed") return "Updated local Zayn data.";
  if (safetyClass === "audio_generation_requires_confirmation") return "Requires confirmation before generating audio.";
  if (safetyClass === "obsidian_preview_apply") return "Creates a preview first. Nothing is written to Obsidian until you apply it.";
  if (safetyClass === "project_memory_requires_confirmation") return "Project memory/map changes require review and confirmation.";
  if (safetyClass === "external_read_future" || safetyClass === "external_write_future" || safetyClass === "unavailable_future") {
    return "Planned capability. Not active yet.";
  }
  return "Zayn will not do this.";
}

export function describeSurfaceCapabilities(
  surface: ActiveSurface,
  context: ContextSnapshot,
): string {
  const normalized = surfaceFor(surface);
  const available = getActionsForSurface(normalized, context)
    .filter((action) => action.evaluatedAvailability === "available")
    .filter((action) => action.category !== "navigation" && action.category !== "settings")
    .slice(0, 6);

  if (normalized === "reader" && !context.hasActiveDocument) {
    return "I can help you import a document, continue from Reader when it is offered, or choose something from your library.";
  }
  if (normalized === "reader" && context.hasUsableSelection) {
    return "I can explain the selected passage, read it aloud, create a note preview, or propose a reading follow-up.";
  }
  if (normalized === "reader") {
    return "I can summarize the document, explain selected text, read aloud, make note previews, or create follow-ups.";
  }
  if (normalized === "projects") {
    return "I can summarize the project, trace terms, compare sources, find tensions, and draft synthesis previews.";
  }
  if (normalized === "tasks") {
    return "I can plan your day, create local follow-ups with confirmation, complete tasks, and clear completed tasks.";
  }
  if (normalized === "notes") {
    return "I can create Obsidian note previews, open the preview center, and explain preview/apply safety.";
  }
  if (normalized === "settings") {
    return "I can open model, voice, TTS, parsing, Obsidian, privacy, or advanced settings.";
  }
  if (available.length) {
    return `I can help with ${available.map((action) => action.shortTitle ?? action.title).join(", ")}.`;
  }
  return "I can route commands, preview actions, ask for confirmation, and keep unsafe or future actions blocked.";
}

export function describeFutureLimitations(): string {
  const future = ZAYN_ACTION_REGISTRY
    .filter((action) => action.availability === "future")
    .map((action) => action.shortTitle ?? action.title);
  return `I cannot use ${future.join(", ")} yet. Those require later explicit opt-in and permissioned integrations.`;
}
