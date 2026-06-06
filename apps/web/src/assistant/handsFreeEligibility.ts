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
  /\bcreate (a )?note\b/i,
  /\badd (it|that|this)?.*obsidian\b/i,
  /\bobsidian\b/i,
  /\bremember\b/i,
  /\btask\b/i,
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
  if (action.safetyClass !== "read_only") return false;
  if (action.executionDecision && action.executionDecision !== "execute_now") return false;
  if (action.confirmationRequired) return false;
  if (!action.canExecute || action.status !== "ready") return false;
  if (
    (action.id.startsWith("nav.") && !action.id.startsWith("nav.settings")) ||
    (action.id.startsWith("settings.") && action.id !== "settings.open") ||
    action.id.startsWith("obsidian.") ||
    action.id.startsWith("task.") ||
    action.id.includes("future") ||
    action.id.includes("import") ||
    action.id === "voice.open_push_to_talk" ||
    action.id === "project.open" ||
    action.id === "project.open_active_chat"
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
