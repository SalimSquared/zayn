import type { ConversationMemory } from "../voice/conversationModeTypes";

export type ActiveSurface =
  | "home"
  | "reader"
  | "projects"
  | "notes"
  | "tasks"
  | "settings"
  | "bookmarks"
  | "command"
  | "companion"
  | "unknown";

export type SettingsTarget =
  | "models"
  | "voice"
  | "tts"
  | "parsing"
  | "obsidian"
  | "privacy"
  | "advanced";

export type ActionSafetyClass =
  | "read_only"
  | "internal_write_requires_confirmation"
  | "internal_write_completed"
  | "audio_generation_requires_confirmation"
  | "obsidian_preview_apply"
  | "project_memory_requires_confirmation"
  | "external_read_future"
  | "external_write_future"
  | "unavailable_future"
  | "forbidden";

export type ActionStatus =
  | "proposed"
  | "ready"
  | "needs_confirmation"
  | "running"
  | "completed"
  | "failed"
  | "unavailable"
  | "missing_context";

export type ActionExecutionStatus =
  | "idle"
  | "planning"
  | "preview"
  | "awaiting_confirmation"
  | "executing"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "blocked"
  | "future";

export type ActionExecutionDecision =
  | "execute_now"
  | "preview_only"
  | "requires_confirmation"
  | "blocked_future"
  | "blocked_forbidden"
  | "missing_context"
  | "missing_settings";

export type ZaynCommandActionId =
  | "nav.home"
  | "nav.reader"
  | "nav.projects"
  | "nav.notes"
  | "nav.tasks"
  | "nav.settings"
  | "document.import_pdf_prompt"
  | "document.import_text_prompt"
  | "document.explain_selection"
  | "document.summarize_current"
  | "document.read_aloud_selection"
  | "document.open_current"
  | "reader.pause"
  | "reader.resume"
  | "reader.next"
  | "reader.previous"
  | "study.quiz_me"
  | "study.give_hint"
  | "study.next_question"
  | "study.stop_quiz"
  | "study.create_flashcards_future"
  | "project.open"
  | "project.summarize"
  | "project.summarize_state"
  | "project.summarize_active_source"
  | "project.trace_term"
  | "project.compare_sources"
  | "project.find_tensions"
  | "project.open_active_chat"
  | "project.show_active_question"
  | "project.answer_active_question"
  | "project.show_map"
  | "project.show_memory_proposals"
  | "project.show_evidence"
  | "project.create_synthesis_preview"
  | "project.save_synthesis_preview"
  | "project.create_synthesis_preview_unavailable"
  | "project.find_relevant_sources"
  | "project.save_to_working_memory_preview"
  | "project.create_memory_proposal"
  | "source.summarize"
  | "source.explain"
  | "source.compare"
  | "source.show_evidence"
  | "document.answer_question"
  | "voice.research_clarify_context"
  | "task.list"
  | "task.create_proposal"
  | "task.create_confirmed"
  | "task.complete"
  | "task.reopen"
  | "task.clear_completed"
  | "task.show_today"
  | "task.show_overdue"
  | "tasks.create_draft"
  | "tasks.summarize"
  | "tasks.review_today"
  | "tasks.review_open"
  | "daily.morning_briefing"
  | "daily.plan_day"
  | "daily.next_action"
  | "daily.review_tasks"
  | "daily.review_open_loops"
  | "daily.focus_session_preview"
  | "daily.end_of_day_review"
  | "daily.convert_plan_to_tasks"
  | "daily.show_unfinished_work"
  | "day.plan"
  | "day.morning_briefing"
  | "reminder.create_future"
  | "notification.schedule_future"
  | "assistant.answer_general"
  | "assistant.make_plan"
  | "plan.start"
  | "plan.next_step"
  | "plan.skip_step"
  | "plan.cancel"
  | "notes.open"
  | "notes.create_preview"
  | "obsidian.open_preview_center"
  | "obsidian.create_note_preview"
  | "obsidian.create_project_note_preview"
  | "obsidian.create_source_note_preview"
  | "obsidian.create_universal_note_preview"
  | "obsidian.append_working_memory_preview"
  | "obsidian.apply_preview_requires_confirmation"
  | "obsidian.write_forbidden_without_preview"
  | "obsidian.preview_unavailable"
  | "settings.open"
  | "settings.open_models"
  | "settings.open_voice"
  | "settings.open_tts"
  | "settings.open_parsing"
  | "settings.open_obsidian"
  | "settings.open_privacy"
  | "settings.open_advanced"
  | "tts.speak_selected"
  | "tts.open_voice_settings"
  | "voice.open_push_to_talk"
  | "voice.pause_wake"
  | "voice.resume_wake"
  | "voice.sleep"
  | "voice.show_diagnostics"
  | "companion.open"
  | "companion.hide"
  | "companion.expand"
  | "companion.collapse"
  | "companion.clear_conversation"
  | "companion.new_conversation"
  | "calendar.create_event_future"
  | "calendar.read_day_future"
  | "youtube.search_future"
  | "voice.push_to_talk_future"
  | "wake_word_future"
  | "browser.automation_future"
  | "mail.read_future"
  | "claude_code.spawn_future"
  | "shell.execute_forbidden"
  | "silent_screen_capture_forbidden"
  | "silent_private_file_read_forbidden"
  | "unreviewed_obsidian_write_forbidden";

export interface ContextSnapshot {
  activeSurface: ActiveSurface;
  activeDocumentId: string | null;
  activeDocumentTitle: string | null;
  activeDocumentKind: "pdf" | "text" | null;
  activeDocumentSegmentCount: number | null;
  selectedPassageText: string | null;
  selectedPassageLabel: string | null;
  selectedPassageSource: string | null;
  selectedPassageCharCount: number | null;
  selectionTimestamp: string | null;
  hasUsableSelection: boolean;
  hasActiveDocument: boolean;
  hasReadableText: boolean;
  activeSegmentId: string | null;
  activeSegmentText: string | null;
  activeSegmentIndex: number | null;
  activeProjectId: string | null;
  activeProjectTitle: string | null;
  activeProjectDescription: string | null;
  activeQuestion: string | null;
  activeSourceId: string | null;
  activeSourceTitle: string | null;
  activeSourceRole: string | null;
  sourceCount: number;
  hasSources: boolean;
  hasActiveProject: boolean;
  hasActiveQuestion: boolean;
  workingMemoryStatus: string | null;
  projectMemoryStatus: string | null;
  projectMapStatus: string | null;
  knowledgeWeavingAvailable: boolean;
  obsidianVaultStatus: string | null;
  lastProjectToolResultSummary: string | null;
  ttsState: string | null;
  playbackActive: boolean;
  obsidianEnabled: boolean | null;
  assistantProviderStatus: string | null;
  openTaskCount: number | null;
  dueTodayTaskCount: number | null;
  overdueTaskCount: number | null;
  nextTaskTitle: string | null;
  timestamp: string;
  conversationMemory?: ConversationMemory | null;
  lastReadPassage?: string | null;
}

export interface ZaynCommandAction {
  id: ZaynCommandActionId;
  label: string;
  description: string;
  safetyClass: ActionSafetyClass;
  status: ActionStatus;
  sourceSurface: ActiveSurface;
  payload: Record<string, unknown>;
  contextSnapshot: ContextSnapshot;
  confirmationRequired: boolean;
  canExecute: boolean;
  disabledReason?: string | null;
  resultSummary: string | null;
  resultMarkdown: string | null;
  speakText?: string | null;
  errorMessage: string | null;
  modelRole?: string | null;
  voiceProvider?: string | null;
  fallbackLabel?: string | null;
  registryActionId?: string | null;
  planId?: string | null;
  executionDecision?: ActionExecutionDecision | null;
  executionStatus?: ActionExecutionStatus | null;
  executionSource?: string | null;
  previewTitle?: string | null;
  previewBody?: string | null;
  confirmationLabel?: string | null;
  cancelLabel?: string | null;
  blockedReason?: string | null;
}

export interface AskZaynRouteResult {
  command: string;
  assistantMessage: string;
  confidence: "high" | "medium" | "low";
  clarificationPrompt?: string | null;
  actions: ZaynCommandAction[];
}

export type ZaynCommandStage =
  | "idle"
  | "listening"
  | "transcript_preview"
  | "sending"
  | "routing"
  | "responding"
  | "speaking"
  | "complete"
  | "error";

export interface ZaynCommandLifecycle {
  commandId: string;
  source: "text_input" | "push_to_talk" | "wake" | "follow_up";
  transcriptPreview: string;
  transcriptLength: number;
  stage: ZaynCommandStage;
  routeLabel?: string | null;
  confidence?: AskZaynRouteResult["confidence"] | null;
  actionId?: string | null;
  responseText?: string | null;
  speakText?: string | null;
  speechStatus?: "off" | "queued" | "speaking" | "complete" | "error" | null;
  speechProvider?: string | null;
  error?: string | null;
  startedAt: string;
  completedAt?: string | null;
}

export function isExecutableAction(action: ZaynCommandAction): boolean {
  return action.canExecute && (action.status === "ready" || action.status === "needs_confirmation");
}
