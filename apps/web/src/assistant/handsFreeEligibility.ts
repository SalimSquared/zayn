import type { ContextSnapshot, ZaynCommandAction } from "./actionTypes";
import type { LocalSettings } from "../types";
import type { ConversationSession } from "../voice/conversationModeTypes";

type ConversationModeSettings = NonNullable<NonNullable<LocalSettings["voice_presence"]>["conversation_mode"]>;

export interface HandsFreeEligibilityInput {
  transcript: string;
  action?: ZaynCommandAction | null;
  context?: ContextSnapshot | null;
  settings?: ConversationModeSettings | null;
  session?: ConversationSession | null;
}

export interface HandsFreeEligibilityResult {
  eligible: boolean;
  reason: string;
  requiredReview: boolean;
  blockedBy:
    | "settings"
    | "session"
    | "transcript"
    | "action"
    | "safety"
    | "context"
    | null;
}

const UNSAFE_TRANSCRIPT_PATTERNS = [
  /\bsave\b/i,
  /\bwrite\b/i,
  /\badd (it|that|this)?.*obsidian\b/i,
  /\bemail\b/i,
  /\bschedule\b/i,
  /\bcalendar\b/i,
  /\bbrowser\b/i,
  /\bweb search\b/i,
  /\bsearch the web\b/i,
  /\bdelete\b/i,
  /\bremove\b/i,
  /\bupdate settings\b/i,
  /\bchange (my )?settings\b/i,
  /\bapi key\b/i,
  /\binstall\b/i,
  /\brun command\b/i,
];

const EXIT_PATTERNS = [
  /^(stop|stop listening|end conversation|that's all|that is all)$/i,
  /^(go to sleep|sleep|sleep now)$/i,
  /^(never mind|nevermind|cancel|pause listening)$/i,
];

function clean(input: string): string {
  return input.trim().replace(/[.!?]+$/g, "").replace(/\s+/g, " ");
}

export function transcriptLooksHandsFreeReadOnlySafe(transcript: string): HandsFreeEligibilityResult {
  const normalized = clean(transcript);
  if (!normalized) {
    return { eligible: false, reason: "Transcript is empty.", requiredReview: true, blockedBy: "transcript" };
  }
  if (EXIT_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return { eligible: false, reason: "Exit command is handled locally.", requiredReview: false, blockedBy: "transcript" };
  }
  if (UNSAFE_TRANSCRIPT_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return { eligible: false, reason: "This may change data or require confirmation.", requiredReview: true, blockedBy: "transcript" };
  }
  return { eligible: true, reason: "Transcript appears read-only.", requiredReview: false, blockedBy: null };
}

export function isActionHandsFreeReadOnlyEligible(action: ZaynCommandAction): boolean {
  const isSafePreview = (
    action.safetyClass === "obsidian_preview_apply" || 
    action.safetyClass === "internal_write_requires_confirmation" ||
    action.safetyClass === "project_memory_requires_confirmation"
  ) && (
    action.id.endsWith("_preview") || 
    action.id.endsWith("_proposal") || 
    action.id.startsWith("notes.create") ||
    action.id.startsWith("project.save_")
  );

  if (action.safetyClass !== "read_only" && !isSafePreview) return false;
  if (action.executionDecision && action.executionDecision !== "execute_now" && action.executionDecision !== "preview_only") return false;
  if (action.confirmationRequired && !isSafePreview) return false;
  if (!action.canExecute || (action.status !== "ready" && action.status !== "needs_confirmation")) return false;
  
  if (
    (action.id.startsWith("nav.") && !action.id.startsWith("nav.settings")) ||
    (action.id.startsWith("settings.") && action.id !== "settings.open") ||
    (action.id.startsWith("obsidian.") && !action.id.endsWith("_preview") && !action.id.includes("memory")) ||
    (action.id.startsWith("task.") && !action.id.endsWith("_proposal")) ||
    (action.id.startsWith("project.") && (action.id === "project.open" || action.id === "project.open_active_chat")) ||
    (action.id.startsWith("daily.") && action.id === "daily.review_tasks") || 
    action.id.includes("future") ||
    action.id.includes("import") ||
    action.id === "voice.open_push_to_talk"
  ) {
    return false;
  }
  return true;
}

export function evaluateHandsFreeEligibility({
  transcript,
  action,
  settings,
  session,
}: HandsFreeEligibilityInput): HandsFreeEligibilityResult {
  if (!settings?.enabled || settings.default_mode !== "conversation" || !settings.hands_free_read_only_enabled) {
    return { eligible: false, reason: "Hands-free read-only mode is off.", requiredReview: true, blockedBy: "settings" };
  }
  if (!session || session.mode !== "conversation" || ["ended", "sleeping", "paused"].includes(session.state)) {
    return { eligible: false, reason: "No active conversation session.", requiredReview: true, blockedBy: "session" };
  }
  const transcriptCheck = transcriptLooksHandsFreeReadOnlySafe(transcript);
  if (!transcriptCheck.eligible) return transcriptCheck;
  if (action && !isActionHandsFreeReadOnlyEligible(action)) {
    return { eligible: false, reason: "The routed action requires review.", requiredReview: true, blockedBy: "action" };
  }
  return { eligible: true, reason: "Read-only hands-free reply allowed.", requiredReview: false, blockedBy: null };
}
