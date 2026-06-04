import type {
  ActionSafetyClass,
  ActionStatus,
  ContextSnapshot,
  ZaynCommandAction,
} from "./actionTypes";
import type { ZaynActionHistoryRecord, ZaynActionHistoryStatus } from "../types";
import {
  evaluateActionAvailability,
  getActionById,
  getActionSafetyCopy,
  getActionsByCommandActionId,
  type ZaynActionAvailability,
  type ZaynActionDefinition,
  type ZaynActionSafety,
} from "./actionRegistry";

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

export type ActionCommandSource =
  | "typed"
  | "voice"
  | "quick_action"
  | "home"
  | "reader"
  | "project"
  | "task"
  | "system";

export interface ZaynActionPlan {
  planId: string;
  actionId: string;
  commandActionId: ZaynCommandAction["id"];
  title: string;
  description: string;
  source: ActionCommandSource;
  input: string;
  payload?: Record<string, unknown>;
  safety: ZaynActionSafety;
  safetyClass: ActionSafetyClass;
  availability: ZaynActionAvailability;
  decision: ActionExecutionDecision;
  requiresConfirmation: boolean;
  previewTitle?: string;
  previewBody?: string;
  confirmationLabel?: string;
  cancelLabel?: string;
  blockedReason?: string;
  createdAt: string;
}

export interface ZaynActionExecutionResult {
  planId: string;
  actionId: string;
  commandActionId: ZaynCommandAction["id"];
  status: "succeeded" | "failed" | "cancelled" | "blocked" | "future";
  title: string;
  message: string;
  data?: unknown;
  createdAt: string;
}

const MUTATION_SAFETY = new Set<ActionSafetyClass>([
  "internal_write_requires_confirmation",
  "audio_generation_requires_confirmation",
  "obsidian_preview_apply",
  "project_memory_requires_confirmation",
]);

const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_\-]{12,}/g,
  /bearer\s+[A-Za-z0-9_\-\.]{12,}/gi,
  /(api[_-]?key|token|secret)\s*[:=]\s*['"]?[^'"\s]{8,}/gi,
];

export function sanitizeActionPreview(value: unknown, limit = 180): string {
  if (value === null || value === undefined) return "";
  let text = String(value).trim();
  for (const pattern of SECRET_PATTERNS) {
    text = text.replace(pattern, "[redacted]");
  }
  if (text.length > limit) {
    return `${text.slice(0, limit).trim()}...`;
  }
  return text;
}

function createPlanId(action: ZaynCommandAction): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `${Date.now()}-${action.id.replace(/\W+/g, "-")}-${randomPart}`;
}

function registryActionFromPayload(action: ZaynCommandAction): ZaynActionDefinition | null {
  const registryActionId = action.payload.registryActionId;
  if (typeof registryActionId !== "string") return null;
  return getActionById(registryActionId) ?? null;
}

export function getRegistryActionForCommand(action: ZaynCommandAction): ZaynActionDefinition | null {
  const explicit = registryActionFromPayload(action);
  if (explicit) return explicit;

  const candidates = getActionsByCommandActionId(action.id);
  if (!candidates.length) return null;
  if (candidates.length === 1) return candidates[0];

  const available = candidates.find((candidate) =>
    evaluateActionAvailability(candidate, action.contextSnapshot).evaluatedAvailability === "available",
  );
  if (available) return available;

  const matchingSafety = candidates.find((candidate) => candidate.safetyClass === action.safetyClass);
  return matchingSafety ?? candidates[0];
}

export function sourceFromLabel(sourceLabel: string, action?: ZaynCommandAction): ActionCommandSource {
  if (sourceLabel.includes("voice")) return "voice";
  if (sourceLabel.includes("home")) return "home";
  if (action?.sourceSurface === "reader") return "reader";
  if (action?.sourceSurface === "projects") return "project";
  if (action?.sourceSurface === "tasks") return "task";
  if (sourceLabel.includes("companion")) return "typed";
  return "system";
}

export function getMissingContextReason(
  registryAction: ZaynActionDefinition | null,
  context: ContextSnapshot,
): string | null {
  if (!registryAction?.requires) return null;
  if (registryAction.requires.activeDocument && !context.hasActiveDocument) {
    return "Open a Reader document first.";
  }
  if (registryAction.requires.selectedPassage && !context.hasUsableSelection) {
    return "Select a passage first.";
  }
  if (registryAction.requires.activeProject && !context.hasActiveProject) {
    return "Open or select a project first.";
  }
  if (registryAction.requires.obsidianConnected && !context.obsidianEnabled) {
    return "Connect Obsidian in Settings first.";
  }
  if (registryAction.requires.voiceProviderReady) {
    return "Configure a voice transcription provider in Settings first.";
  }
  return null;
}

export function isMutationAction(action: ZaynCommandAction): boolean {
  return action.confirmationRequired || MUTATION_SAFETY.has(action.safetyClass);
}

export function shouldRequireConfirmation(action: ZaynCommandAction, registryAction?: ZaynActionDefinition | null): boolean {
  if (action.confirmationRequired) return true;
  if (registryAction?.safety === "requires_confirmation") return true;
  if (registryAction?.safety === "local_write") return true;
  if (registryAction?.safety === "project_memory_preview") return true;
  if (action.safetyClass === "internal_write_requires_confirmation") return true;
  if (action.safetyClass === "audio_generation_requires_confirmation") return true;
  if (action.safetyClass === "project_memory_requires_confirmation") return true;
  return false;
}

export function decideExecutionPolicy(
  action: ZaynCommandAction,
  registryAction: ZaynActionDefinition | null,
): ActionExecutionDecision {
  if (action.safetyClass === "forbidden" || registryAction?.safety === "forbidden") {
    return "blocked_forbidden";
  }
  if (
    action.safetyClass === "external_read_future" ||
    action.safetyClass === "external_write_future" ||
    action.safetyClass === "unavailable_future" ||
    registryAction?.availability === "future" ||
    registryAction?.safety === "external_future"
  ) {
    return "blocked_future";
  }
  if (action.status === "missing_context") return "missing_context";
  if (registryAction) {
    const evaluated = evaluateActionAvailability(registryAction, action.contextSnapshot);
    if (evaluated.evaluatedAvailability === "requires_context") return "missing_context";
    if (evaluated.evaluatedAvailability === "requires_settings") return "missing_settings";
    if (evaluated.evaluatedAvailability === "future") return "blocked_future";
    if (evaluated.evaluatedAvailability === "forbidden") return "blocked_forbidden";
  }
  if (shouldRequireConfirmation(action, registryAction)) return "requires_confirmation";
  if (registryAction?.safety === "preview_only" || registryAction?.safety === "obsidian_preview") {
    return "preview_only";
  }
  return "execute_now";
}

export function getConfirmationCopy(action: ZaynCommandAction, registryAction?: ZaynActionDefinition | null): string {
  if (action.id === "task.create_proposal") return "Create local task";
  if (action.id === "task.complete") return "Complete task";
  if (action.id === "task.reopen") return "Reopen task";
  if (action.id === "task.clear_completed") return "Archive completed";
  if (action.id === "tts.speak_selected") return "Generate audio";
  if (registryAction?.safety === "project_memory_preview") return "Review in Projects";
  return "Confirm";
}

function previewTitleForDecision(decision: ActionExecutionDecision, action: ZaynCommandAction): string {
  if (decision === "blocked_future") return "Planned capability";
  if (decision === "blocked_forbidden") return "Blocked";
  if (decision === "missing_context") return "Context needed";
  if (decision === "missing_settings") return "Settings needed";
  if (decision === "requires_confirmation") return "Confirm before changing anything";
  if (decision === "preview_only") return "Preview first";
  return action.label;
}

function blockedReasonForDecision(
  decision: ActionExecutionDecision,
  action: ZaynCommandAction,
  registryAction: ZaynActionDefinition | null,
): string | undefined {
  if (decision === "blocked_forbidden") {
    return registryAction?.forbiddenReason ?? action.disabledReason ?? "Zayn will not do this.";
  }
  if (decision === "blocked_future") {
    return registryAction?.futureReason ?? action.disabledReason ?? "Planned capability. Not active yet.";
  }
  if (decision === "missing_context") {
    return action.disabledReason ?? getMissingContextReason(registryAction, action.contextSnapshot) ?? "More context is needed.";
  }
  if (decision === "missing_settings") {
    return action.disabledReason ?? "Check the required settings first.";
  }
  return undefined;
}

function statusForDecision(decision: ActionExecutionDecision, action: ZaynCommandAction): ActionStatus {
  if (decision === "requires_confirmation") return "needs_confirmation";
  if (decision === "blocked_future" || decision === "blocked_forbidden" || decision === "missing_settings") return "unavailable";
  if (decision === "missing_context") return "missing_context";
  return action.status;
}

function safetyFromAction(action: ZaynCommandAction, registryAction: ZaynActionDefinition | null): ZaynActionSafety {
  if (registryAction) return registryAction.safety;
  if (action.safetyClass === "forbidden") return "forbidden";
  if (action.safetyClass.includes("future")) return "external_future";
  if (action.safetyClass === "obsidian_preview_apply") return "obsidian_preview";
  if (action.safetyClass === "project_memory_requires_confirmation") return "project_memory_preview";
  if (isMutationAction(action)) return "requires_confirmation";
  return "read_only";
}

export function createActionPlan(
  action: ZaynCommandAction,
  input: string,
  sourceLabel: string,
): ZaynActionPlan {
  const registryAction = getRegistryActionForCommand(action);
  const decision = decideExecutionPolicy(action, registryAction);
  const blockedReason = blockedReasonForDecision(decision, action, registryAction);
  const safety = safetyFromAction(action, registryAction);

  return {
    planId: createPlanId(action),
    actionId: registryAction?.id ?? action.id,
    commandActionId: action.id,
    title: registryAction?.title ?? action.label,
    description: registryAction?.description ?? action.description,
    source: sourceFromLabel(sourceLabel, action),
    input,
    payload: action.payload,
    safety,
    safetyClass: registryAction?.safetyClass ?? action.safetyClass,
    availability: registryAction?.availability ?? (action.status === "missing_context" ? "requires_context" : "available"),
    decision,
    requiresConfirmation: decision === "requires_confirmation",
    previewTitle: previewTitleForDecision(decision, action),
    previewBody: registryAction ? getActionSafetyCopy(registryAction) : action.description,
    confirmationLabel: getConfirmationCopy(action, registryAction),
    cancelLabel: "Cancel",
    blockedReason,
    createdAt: new Date().toISOString(),
  };
}

export function applyPlanToAction(action: ZaynCommandAction, plan: ZaynActionPlan): ZaynCommandAction {
  const blocked = ["blocked_future", "blocked_forbidden", "missing_context", "missing_settings"].includes(plan.decision);
  return {
    ...action,
    registryActionId: plan.actionId,
    planId: plan.planId,
    executionDecision: plan.decision,
    executionStatus:
      plan.decision === "blocked_future"
        ? "future"
        : blocked
          ? "blocked"
          : plan.decision === "requires_confirmation"
            ? "awaiting_confirmation"
            : plan.decision === "preview_only"
              ? "preview"
              : "idle",
    executionSource: plan.source,
    previewTitle: plan.previewTitle,
    previewBody: plan.previewBody,
    confirmationLabel: plan.confirmationLabel,
    cancelLabel: plan.cancelLabel,
    blockedReason: plan.blockedReason ?? null,
    confirmationRequired: plan.requiresConfirmation || action.confirmationRequired,
    canExecute: blocked ? false : action.canExecute,
    status: statusForDecision(plan.decision, action),
    disabledReason: plan.blockedReason ?? action.disabledReason ?? null,
    payload: {
      ...action.payload,
      registryActionId: plan.actionId,
      planId: plan.planId,
      executionDecision: plan.decision,
      executionSource: plan.source,
    },
  };
}

export function createBlockedResult(plan: ZaynActionPlan): ZaynActionExecutionResult {
  const future = plan.decision === "blocked_future";
  return {
    planId: plan.planId,
    actionId: plan.actionId,
    commandActionId: plan.commandActionId,
    status: future ? "future" : "blocked",
    title: plan.title,
    message:
      plan.blockedReason ??
      (future ? "Planned capability. Not active yet." : "This action is blocked."),
    createdAt: new Date().toISOString(),
  };
}

export function createFutureResult(plan: ZaynActionPlan): ZaynActionExecutionResult {
  return {
    ...createBlockedResult(plan),
    status: "future",
  };
}

export function createCancelledResult(plan: ZaynActionPlan): ZaynActionExecutionResult {
  return {
    planId: plan.planId,
    actionId: plan.actionId,
    commandActionId: plan.commandActionId,
    status: "cancelled",
    title: plan.title,
    message: "Canceled. Nothing was written or executed.",
    createdAt: new Date().toISOString(),
  };
}

export function historyStatusForPlan(plan: ZaynActionPlan): ZaynActionHistoryStatus {
  if (plan.decision === "blocked_future") return "future";
  if (plan.decision === "blocked_forbidden" || plan.decision === "missing_context" || plan.decision === "missing_settings") {
    return "blocked";
  }
  if (plan.decision === "requires_confirmation") return "previewed";
  if (plan.decision === "preview_only") return "previewed";
  return "planned";
}

export function createHistoryRecordFromPlan(
  plan: ZaynActionPlan,
  action: ZaynCommandAction,
  status: ZaynActionHistoryStatus = historyStatusForPlan(plan),
  summary?: string,
): ZaynActionHistoryRecord {
  return {
    planId: plan.planId,
    actionId: plan.actionId,
    actionTitle: sanitizeActionPreview(plan.title, 120),
    source: plan.source,
    surface: action.sourceSurface,
    safety: plan.safety,
    decision: plan.decision,
    status,
    summary: sanitizeActionPreview(summary ?? plan.previewTitle ?? plan.description, 160),
    userInputPreview: sanitizeActionPreview(plan.input, 160),
    resultPreview: "",
    createdAt: plan.createdAt,
    completedAt: ["succeeded", "failed", "cancelled", "blocked", "future"].includes(status)
      ? new Date().toISOString()
      : "",
    requiresConfirmation: plan.requiresConfirmation,
    blockedReason: sanitizeActionPreview(plan.blockedReason, 160),
  };
}

export function createHistoryRecordFromAction(
  action: ZaynCommandAction,
  status: ZaynActionHistoryStatus,
  fallbackInput = "",
): ZaynActionHistoryRecord {
  const now = new Date().toISOString();
  return {
    planId: action.planId ?? `${now}-${action.id}`,
    actionId: action.registryActionId ?? action.id,
    actionTitle: sanitizeActionPreview(action.label, 120),
    source: action.executionSource ?? "system",
    surface: action.sourceSurface,
    safety: action.safetyClass,
    decision: action.executionDecision ?? "execute_now",
    status,
    summary: sanitizeActionPreview(action.resultSummary ?? action.disabledReason ?? action.errorMessage ?? action.description, 160),
    userInputPreview: sanitizeActionPreview(fallbackInput, 160),
    resultPreview: sanitizeActionPreview(action.resultMarkdown ?? action.resultSummary ?? action.errorMessage, 180),
    createdAt: now,
    completedAt: now,
    requiresConfirmation: action.confirmationRequired,
    blockedReason: sanitizeActionPreview(action.blockedReason ?? action.disabledReason, 160),
  };
}
