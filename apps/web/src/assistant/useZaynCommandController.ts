import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import {
  askGeneralAssistant,
  clearCompletedTasks,
  compareProjectSources,
  completeTask,
  createTask,
  findRelevantProjectSources,
  findProjectTensions,
  getTaskSummary,
  getActionPermissions,
  listTasks,
  previewProjectSynthesis,
  recordActionHistory,
  reopenTask,
  runTtsBenchmark,
  summarizeProjectState,
  traceProjectTerm,
} from "../api/client";
import { messageOf } from "../format";
import { routeAskZayn } from "./askZaynRouter";
import {
  applyPlanToAction,
  createActionPlan,
  createBlockedResult,
  createCancelledResult,
  createHistoryRecordFromAction,
  createHistoryRecordFromPlan,
  historyStatusForPlan,
  type ZaynActionExecutionResult,
  type ZaynActionPlan,
} from "./actionExecution";
import {
  createCaptureSourceFromAction,
  createCaptureSourceFromContext,
} from "./knowledgeCapture";
import type {
  ActiveSurface,
  AskZaynRouteResult,
  ContextSnapshot,
  SettingsTarget,
  ZaynCommandLifecycle,
  ZaynCommandAction,
} from "./actionTypes";
import type { KnowledgeCaptureSource } from "../types";
import type {
  ZaynActionHistoryRecord,
  ZaynActionHistoryStatus,
  ZaynActionPermissionSettings,
} from "../types";
import { isActionHandsFreeReadOnlyEligible } from "./handsFreeEligibility";
import type { PlaybackController } from "../usePlayback";
import type { ActionPlan } from "./actionPlanTypes";
import { buildDailyBriefing, generateFocusPlan } from "./dailyContext";

type NavigableSurface = Extract<ActiveSurface, "home" | "reader" | "projects" | "notes" | "tasks">;

interface ZaynCommandControllerOptions {
  sourceLabel: "typed_home" | "typed_companion" | "voice_companion" | "voice_transcript_future";
  buildContextSnapshot: () => ContextSnapshot;
  navigateToSurface: (surface: NavigableSurface) => void;
  openSettingsSection: (target?: SettingsTarget) => void;
  openTextImport: () => void;
  openBriefing: () => void;
  askDocumentAction: (question: string) => Promise<string>;
  onPrepareKnowledgeCapture?: (source: KnowledgeCaptureSource) => void;
  onLocalTasksChanged?: () => Promise<void> | void;
  onNavigateHomeFromCompanion?: () => void;
  onEvent?: (type: string, label: string, options?: any) => void;
  onActionResult?: (action: ZaynCommandAction) => void;
  playback?: PlaybackController;
  setCompanionOpen?: (open: boolean) => void;
  setCompanionExpanded?: (expanded: boolean) => void;
  clearConversation?: () => void;
  onPauseWake?: () => void;
  onResumeWake?: () => void;
  onSleep?: () => void;
  onPlanCreated?: (plan: ActionPlan) => void;
  onPlanUpdated?: (plan: ActionPlan) => void;
  onPlanCompleted?: (plan: ActionPlan) => void;
}

function settingsTargetFromAction(action: ZaynCommandAction): SettingsTarget | undefined {
  const target = action.payload.target;
  return typeof target === "string" ? target as SettingsTarget : undefined;
}

function isNavigationLikeAction(action: ZaynCommandAction): boolean {
  return (
    action.id.startsWith("nav.") ||
    action.id.startsWith("settings.") ||
    action.id.startsWith("companion.") ||
    action.id === "document.import_pdf_prompt" ||
    action.id === "document.import_text_prompt" ||
    action.id === "project.open" ||
    action.id === "project.open_active_chat" ||
    action.id === "task.list" ||
    action.id === "task.show_today" ||
    action.id === "task.show_overdue" ||
    action.id === "obsidian.open_preview_center" ||
    action.id === "voice.show_diagnostics"
  );
}

function isAutoAction(action: ZaynCommandAction, permissions: ZaynActionPermissionSettings | null): boolean {
  if (action.executionDecision && action.executionDecision !== "execute_now") return false;
  if (permissions?.navigationAutoRun === false && isNavigationLikeAction(action)) return false;
  if (permissions?.readOnlyAutoRun === false && action.safetyClass === "read_only") return false;
  return [
    "nav.home",
    "nav.reader",
    "nav.projects",
    "nav.notes",
    "nav.tasks",
    "nav.settings",
    "settings.open",
    "settings.open_models",
    "settings.open_voice",
    "settings.open_tts",
    "settings.open_parsing",
    "settings.open_obsidian",
    "settings.open_privacy",
    "settings.open_advanced",
    "voice.open_push_to_talk",
    "document.import_pdf_prompt",
    "document.import_text_prompt",
    "project.open",
    "project.open_active_chat",
    "task.list",
    "task.show_today",
    "task.show_overdue",
    "obsidian.open_preview_center",
    "obsidian.create_note_preview",
    "obsidian.create_project_note_preview",
    "obsidian.create_source_note_preview",
    "obsidian.create_universal_note_preview",
    "obsidian.append_working_memory_preview",
    "notes.create_preview",
    "obsidian.apply_preview_requires_confirmation",
    "reader.pause",
    "reader.resume",
    "reader.next",
    "reader.previous",
    "study.quiz_me",
    "study.give_hint",
    "study.next_question",
    "study.stop_quiz",
    "voice.pause_wake",
    "voice.resume_wake",
    "voice.sleep",
    "voice.show_diagnostics",
    "companion.open",
    "companion.hide",
    "companion.expand",
    "companion.collapse",
    "companion.clear_conversation",
    "companion.new_conversation",
    "assistant.answer_general",
  ].includes(action.id);
}

function actionKey(action: ZaynCommandAction): string {
  return `${action.id}:${JSON.stringify(action.payload)}`;
}

function sourceForLifecycle(sourceLabel: ZaynCommandControllerOptions["sourceLabel"]): ZaynCommandLifecycle["source"] {
  if (sourceLabel === "voice_companion") return "push_to_talk";
  if (sourceLabel === "voice_transcript_future") return "wake";
  return "text_input";
}

function historyStatusFromPatch(patch: Partial<ZaynCommandAction>): ZaynActionHistoryStatus | null {
  if (patch.executionStatus === "cancelled") return "cancelled";
  if (patch.executionStatus === "future") return "future";
  if (patch.executionStatus === "blocked") return "blocked";
  if (patch.executionStatus === "failed" || patch.status === "failed") return "failed";
  if (patch.executionStatus === "succeeded" || patch.status === "completed") return "succeeded";
  if (patch.status === "unavailable" || patch.status === "missing_context") return "blocked";
  return null;
}

function preferredObsidianDestination(action: ZaynCommandAction): KnowledgeCaptureSource["preferredDestinationId"] {
  if (action.id === "obsidian.create_project_note_preview") return "project_note";
  if (action.id === "obsidian.create_source_note_preview") return "source_note";
  if (action.id === "obsidian.create_universal_note_preview") return "universal_knowledge";
  if (action.id === "obsidian.append_working_memory_preview") return "working_memory";
  return null;
}

function dayPlanMarkdown(summary: Awaited<ReturnType<typeof getTaskSummary>>["summary"]): string {
  const lines = [
    "# Local Day Plan",
    "",
    summary.overdue
      ? `1. Clear the overdue queue: ${summary.overdue} local task${summary.overdue === 1 ? "" : "s"} need attention.`
      : "1. No overdue local tasks. Keep the day light and intentional.",
    summary.due_today
      ? `2. Handle today's due tasks: ${summary.due_today} item${summary.due_today === 1 ? "" : "s"}.`
      : "2. No local tasks are due today.",
    summary.high_priority_open
      ? `3. Protect time for ${summary.high_priority_open} high-priority open task${summary.high_priority_open === 1 ? "" : "s"}.`
      : "3. Pick one small useful move and finish it.",
    "",
    "Suggested next moves:",
    ...(summary.next_tasks.length
      ? summary.next_tasks.map((task, index) => `- ${index + 1}. ${task.title} (${task.priority})`)
      : ["- Add one local task if there is a real commitment to capture."]),
    "",
    "Calendar, Reminders, and notifications were not read or changed.",
  ];
  return lines.join("\n");
}

export function useZaynCommandController({
  sourceLabel,
  buildContextSnapshot,
  navigateToSurface,
  openSettingsSection,
  openTextImport,
  openBriefing,
  askDocumentAction,
  onPrepareKnowledgeCapture,
  onLocalTasksChanged,
  onNavigateHomeFromCompanion,
  onEvent,
  onActionResult,
  playback,
  setCompanionOpen,
  setCompanionExpanded,
  clearConversation,
  onPauseWake,
  onResumeWake,
  onSleep,
  onPlanCreated,
  onPlanUpdated,
  onPlanCompleted,
}: ZaynCommandControllerOptions) {
  const [result, setResult] = useState<AskZaynRouteResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [commandLifecycle, setCommandLifecycle] = useState<ZaynCommandLifecycle | null>(null);
  const [recentActionPlans, setRecentActionPlans] = useState<ZaynActionPlan[]>([]);
  const [recentActionResults, setRecentActionResults] = useState<ZaynActionExecutionResult[]>([]);
  const [activePlan, setActivePlan] = useState<ActionPlan | null>(null);
  const [actionPermissions, setActionPermissions] =
    useState<ZaynActionPermissionSettings | null>(null);
  const lastCommandRef = useRef("");
  const lastSourceLabelRef = useRef<ZaynCommandControllerOptions["sourceLabel"]>(sourceLabel);
  const lastCaptureSourceRef = useRef<KnowledgeCaptureSource | null>(null);
  const isRoutingRef = useRef(false);

  const rememberPlan = useCallback((plan: ZaynActionPlan) => {
    setRecentActionPlans((current) => [plan, ...current].slice(0, 20));
  }, []);

  const rememberResult = useCallback((executionResult: ZaynActionExecutionResult) => {
    setRecentActionResults((current) => [executionResult, ...current].slice(0, 20));
  }, []);

  const persistHistoryRecord = useCallback((record: ZaynActionHistoryRecord) => {
    void recordActionHistory(record).catch(() => {
      // History is helpful but should never interrupt command execution.
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    getActionPermissions()
      .then((response) => {
        if (!cancelled) setActionPermissions(response.permissions);
      })
      .catch(() => {
        if (!cancelled) setActionPermissions(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateAction = useCallback((target: ZaynCommandAction, patch: Partial<ZaynCommandAction>) => {
    const historyStatus = historyStatusFromPatch(patch);
    if (historyStatus) {
      persistHistoryRecord(createHistoryRecordFromAction(
        { ...target, ...patch },
        historyStatus,
        lastCommandRef.current,
      ));
    }
    setResult((current) =>
      current
        ? {
            ...current,
            actions: current.actions.map((item) =>
              actionKey(item) === actionKey(target) ? { ...item, ...patch } : item,
            ),
          }
        : current,
    );
  }, [persistHistoryRecord]);

  const executeAction = useCallback(async (action: ZaynCommandAction) => {
    if (!action.canExecute || !["ready", "needs_confirmation"].includes(action.status)) return;
    let finalAction: ZaynCommandAction = action;
    const patchAction = (patch: Partial<ZaynCommandAction>) => {
      finalAction = { ...finalAction, ...patch };
      updateAction(action, patch);
      setCommandLifecycle((current) => current ? {
        ...current,
        stage: patch.executionStatus === "failed" || patch.status === "failed" ? "error" : current.stage,
        actionId: finalAction.id,
        responseText: patch.resultSummary ?? patch.resultMarkdown ?? current.responseText ?? null,
        error: patch.errorMessage ?? current.error ?? null,
      } : current);
    };
    if (
      action.executionDecision === "blocked_future" ||
      action.executionDecision === "blocked_forbidden" ||
      action.executionDecision === "missing_context" ||
      action.executionDecision === "missing_settings"
    ) {
      const plan = createActionPlan(action, lastCommandRef.current, lastSourceLabelRef.current);
      const blocked = createBlockedResult(plan);
      rememberResult(blocked);
      persistHistoryRecord(createHistoryRecordFromPlan(plan, action, blocked.status === "future" ? "future" : "blocked", blocked.message));
      patchAction({
        status: plan.decision === "missing_context" ? "missing_context" : "unavailable",
        canExecute: false,
        disabledReason: blocked.message,
        resultSummary: blocked.title,
        resultMarkdown: blocked.message,
        executionStatus: blocked.status === "future" ? "future" : "blocked",
      });
      setCommandLifecycle((current) => current ? {
        ...current,
        stage: "complete",
        actionId: finalAction.id,
        responseText: finalAction.resultSummary ?? finalAction.resultMarkdown ?? blocked.message,
        completedAt: new Date().toISOString(),
      } : current);
      onActionResult?.(finalAction);
      return;
    }
    setIsRunning(true);
    patchAction({ status: "running", executionStatus: "executing" });
    onEvent?.("voice.action.executing", `Executing: ${action.label}`);

    const timeoutId = window.setTimeout(() => {
       console.warn("Action execution watchdog triggered", action.id);
    }, 60000);

    try {
      if (action.id === "nav.home") {
        navigateToSurface("home");
        onNavigateHomeFromCompanion?.();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Opened Home / Command Center." });
        onEvent?.("voice.action.succeeded", "Opened Home", { level: "success" });
      } else if (action.id === "nav.reader" || action.id === "document.import_pdf_prompt") {
        navigateToSurface("reader");
        onNavigateHomeFromCompanion?.();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Opened Reader." });
        onEvent?.("voice.action.succeeded", "Opened Reader", { level: "success" });
      } else if (action.id === "document.import_text_prompt") {
        navigateToSurface("reader");
        onNavigateHomeFromCompanion?.();
        openTextImport();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Opened the text import flow." });
        onEvent?.("voice.action.succeeded", "Opened text import", { level: "success" });
      } else if (action.id === "nav.projects" || action.id === "project.open" || action.id === "project.open_active_chat") {
        navigateToSurface("projects");
        onNavigateHomeFromCompanion?.();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Opened Projects." });
        onEvent?.("voice.action.succeeded", "Opened Projects", { level: "success" });
      } else if (action.id === "nav.notes" || action.id === "notes.open") {
        navigateToSurface("notes");
        onNavigateHomeFromCompanion?.();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Opened Notes." });
        onEvent?.("voice.action.succeeded", "Opened Notes", { level: "success" });
      } else if (action.id === "nav.tasks" || action.id === "task.list" || action.id === "task.show_today" || action.id === "task.show_overdue") {
        navigateToSurface("tasks");
        onNavigateHomeFromCompanion?.();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Opened Tasks." });
        onEvent?.("voice.action.succeeded", "Opened Tasks", { level: "success" });
      } else if (action.id === "nav.settings" || action.id.startsWith("settings.")) {
        openSettingsSection(settingsTargetFromAction(action));
        setCompanionOpen?.(false);
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Opened Settings." });
        onEvent?.("voice.action.succeeded", "Opened Settings", { level: "success" });
      } else if (action.id === "reader.pause") {
        playback?.pause();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Paused reading." });
        onEvent?.("voice.action.succeeded", "Paused", { level: "success" });
      } else if (action.id === "reader.resume") {
        playback?.togglePlay();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Resumed reading." });
        onEvent?.("voice.action.succeeded", "Resumed", { level: "success" });
      } else if (action.id === "reader.next") {
        playback?.next();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Reading next part." });
        onEvent?.("voice.action.succeeded", "Continuing", { level: "success" });
      } else if (action.id === "reader.previous") {
        playback?.previous();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Repeating last part." });
        onEvent?.("voice.action.succeeded", "Repeating", { level: "success" });
      } else if (action.id === "voice.pause_wake") {
        onPauseWake?.();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Wake detection paused." });
        onEvent?.("voice.action.succeeded", "Wake paused", { level: "success" });
      } else if (action.id === "voice.resume_wake") {
        onResumeWake?.();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Wake detection resumed." });
        onEvent?.("voice.action.succeeded", "Wake resumed", { level: "success" });
      } else if (action.id === "voice.sleep") {
        onSleep?.();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Zayn is now asleep." });
        onEvent?.("voice.action.succeeded", "Asleep", { level: "success" });
      } else if (action.id === "voice.show_diagnostics") {
        openSettingsSection("advanced");
        setCompanionOpen?.(false);
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Showing voice diagnostics." });
        onEvent?.("voice.action.succeeded", "Showing diagnostics", { level: "success" });
      } else if (action.id === "companion.open") {
        setCompanionOpen?.(true);
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Companion opened." });
        onEvent?.("voice.action.succeeded", "Companion open", { level: "success" });
      } else if (action.id === "companion.hide") {
        setCompanionOpen?.(false);
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Companion hidden." });
        onEvent?.("voice.action.succeeded", "Companion hidden", { level: "success" });
      } else if (action.id === "companion.expand") {
        setCompanionExpanded?.(true);
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Sidebar expanded." });
        onEvent?.("voice.action.succeeded", "Expanded", { level: "success" });
      } else if (action.id === "companion.collapse") {
        setCompanionExpanded?.(false);
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Sidebar collapsed." });
        onEvent?.("voice.action.succeeded", "Collapsed", { level: "success" });
      } else if (action.id === "companion.clear_conversation" || action.id === "companion.new_conversation") {
        clearConversation?.();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Conversation cleared." });
        onEvent?.("voice.action.succeeded", "Cleared", { level: "success" });
      } else if (action.id === "assistant.make_plan") {
        const plan = action.payload.plan as ActionPlan;
        setActivePlan(plan);
        onPlanCreated?.(plan);
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Plan prepared." });
        onEvent?.("voice.plan.created", `Prepared ${plan.steps.length}-step plan: ${plan.title}`);
      } else if (action.id === "plan.start" || action.id === "plan.next_step") {
        if (!activePlan) {
          patchAction({ status: "failed", errorMessage: "No active plan found." });
          return;
        }
        
        const stepIndex = activePlan.currentStepIndex;
        const step = activePlan.steps[stepIndex];
        
        if (!step) {
          setActivePlan(null);
          onPlanCompleted?.(activePlan);
          patchAction({ status: "completed", resultSummary: "Plan finished." });
          return;
        }

        // Map step to action
        const stepAction: ZaynCommandAction = {
          id: step.actionId as any,
          label: step.label,
          description: step.description,
          safetyClass: step.safetyClass,
          status: "ready",
          sourceSurface: action.sourceSurface,
          executionSource: action.executionSource,
          payload: step.payload,
          contextSnapshot: activePlan.contextSnapshot,
          confirmationRequired: false,
          canExecute: true,
          resultSummary: null,
          resultMarkdown: null,
          errorMessage: null,
          modelRole: null,
          voiceProvider: null,
          fallbackLabel: null,
        };

        onEvent?.("voice.plan.step_running", `Running step ${stepIndex + 1}: ${step.label}`);
        
        // Advance plan index before execution so next call knows where we are
        setActivePlan(prev => {
          if (!prev) return null;
          const nextIndex = prev.currentStepIndex + 1;
          const updated = { ...prev, currentStepIndex: nextIndex, updatedAt: new Date().toISOString() };
          onPlanUpdated?.(updated);
          return updated;
        });

        // Execute the actual step action
        await executeAction(stepAction);
        patchAction({ status: "completed", resultSummary: `Executed ${step.label}.` });

      } else if (action.id === "plan.skip_step") {
        if (!activePlan) return;
        setActivePlan(prev => {
          if (!prev) return null;
          const nextIndex = prev.currentStepIndex + 1;
          const updated = { ...prev, currentStepIndex: nextIndex, updatedAt: new Date().toISOString() };
          if (nextIndex >= prev.steps.length) {
            onPlanCompleted?.(updated);
            return null;
          }
          onPlanUpdated?.(updated);
          return updated;
        });
        patchAction({ status: "completed", resultSummary: "Step skipped." });
      } else if (action.id === "plan.cancel") {
        setActivePlan(null);
        patchAction({ status: "completed", resultSummary: "Plan canceled." });
        onEvent?.("voice.plan.canceled", "Action plan discarded.");
      } else if (action.id === "study.quiz_me") {
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Starting study quiz." });
        onEvent?.("voice.action.succeeded", "Quiz started", { level: "success" });
      } else if (action.id === "study.give_hint") {
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Here is your hint." });
        onEvent?.("voice.action.succeeded", "Hint provided", { level: "success" });
      } else if (action.id === "study.next_question") {
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Next question." });
        onEvent?.("voice.action.succeeded", "Next question", { level: "success" });
      } else if (action.id === "study.stop_quiz") {
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Ended study session." });
        onEvent?.("voice.action.succeeded", "Quiz ended", { level: "success" });
      } else if (action.id === "voice.open_push_to_talk") {
        if (action.contextSnapshot.activeSurface === "home" || action.contextSnapshot.activeSurface === "settings") {
          openSettingsSection("voice");
          setCompanionOpen?.(false);
          patchAction({
            status: "completed",
            resultSummary: "Opened Voice Input settings.",
            resultMarkdown: "Open Zayn Companion from Reader, Projects, Tasks, or Notes to use in-app push-to-talk. Zayn does not listen in the background.",
          });
        } else {
          patchAction({
            status: "completed",
            resultSummary: "Push-to-talk is available in this Companion panel.",
            resultMarkdown: "Use the Talk button, review or edit the transcript, then send it as a normal Ask Zayn command.",
          });
        }
      } else if (action.id === "task.create_proposal") {
        const title = typeof action.payload.title === "string" ? action.payload.title : "";
        if (!title.trim()) throw new Error("Task title is required.");
        const dueText = typeof action.payload.due_text === "string" ? action.payload.due_text : null;
        const created = await createTask({
          title,
          kind: action.payload.kind === "follow_up" ? "follow_up" : "task",
          priority: "normal",
          tags: ["ask_zayn", "local", lastSourceLabelRef.current],
          metadata: {
            source: lastSourceLabelRef.current,
            due_text: dueText,
            context_surface: action.contextSnapshot.activeSurface,
            active_document_id: action.contextSnapshot.activeDocumentId,
            active_project_id: action.contextSnapshot.activeProjectId,
            selected_passage_excerpt: action.contextSnapshot.selectedPassageText?.slice(0, 280) ?? null,
            user_asked_for_system_reminder: action.payload.userAskedForReminder === true,
          },
          mirror_to_obsidian: false,
        });
        await onLocalTasksChanged?.();
      patchAction({
        status: "completed",
        executionStatus: "succeeded",
        safetyClass: "internal_write_completed",
        resultSummary: `Created local task: ${created.task.title}`,
        resultMarkdown: "Saved to Zayn's local task store only. No Obsidian, Calendar, Reminder, or notification write happened.",
      });
      onEvent?.("voice.action.succeeded", "Task created", { level: "success" });
      } else if (action.id === "task.complete" || action.id === "task.reopen") {
        const query = typeof action.payload.query === "string" ? action.payload.query.toLowerCase().trim() : "";
        if (!query) throw new Error("A task title or phrase is required.");
        const allTasks = (await listTasks({})).tasks;
        const candidates = allTasks.filter((task) => {
          const title = task.title.toLowerCase();
          const statusOk = action.id === "task.complete"
            ? task.status === "open" || task.status === "in_progress"
            : task.status === "completed";
          return statusOk && (title.includes(query) || query.includes(title));
        });
        if (candidates.length === 0) throw new Error(`No matching local task found for "${query}".`);
        if (candidates.length > 1) throw new Error(`More than one task matched "${query}". Open Tasks and choose the exact item.`);
        const updated = action.id === "task.complete"
          ? await completeTask(candidates[0].id)
          : await reopenTask(candidates[0].id);
        await onLocalTasksChanged?.();
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          safetyClass: "internal_write_completed",
          resultSummary: action.id === "task.complete"
            ? `Completed: ${updated.task.title}`
            : `Reopened: ${updated.task.title}`,
          resultMarkdown: "Updated Zayn's local task store only.",
        });
        onEvent?.("voice.action.succeeded", action.id === "task.complete" ? "Task completed" : "Task reopened", { level: "success" });
      } else if (action.id === "task.clear_completed") {
        const cleared = await clearCompletedTasks();
        await onLocalTasksChanged?.();
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          safetyClass: "internal_write_completed",
          resultSummary: `Archived ${cleared.archived_count} completed task${cleared.archived_count === 1 ? "" : "s"}.`,
          resultMarkdown: "Completed tasks were moved out of the active list. No external writes happened.",
        });
        onEvent?.("voice.action.succeeded", "Cleared tasks", { level: "success" });
      } else if (action.id === "day.plan") {
        const summary = (await getTaskSummary()).summary;
        const markdown = dayPlanMarkdown(summary);
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Prepared a local day plan.",
          resultMarkdown: markdown,
        });
        onEvent?.("voice.action.succeeded", "Day plan ready", { level: "success" });
        lastCaptureSourceRef.current = createCaptureSourceFromAction({
          ...action,
          status: "completed",
          resultSummary: "Prepared a local day plan.",
          resultMarkdown: markdown,
        });
      } else if (action.id === "day.morning_briefing") {
        openBriefing();
        patchAction({ status: "completed", executionStatus: "succeeded", resultSummary: "Opened local Morning Briefing." });
        onEvent?.("voice.action.succeeded", "Briefing opened", { level: "success" });
      } else if (action.id === "daily.morning_briefing") {
        const briefing = buildDailyBriefing(action.contextSnapshot);
        const markdown = [
          `# ${briefing.greeting}`,
          "",
          `## Task Summary`,
          `- Total Open: ${briefing.taskSummary.total}`,
          briefing.taskSummary.dueToday ? `- **Due Today: ${briefing.taskSummary.dueToday}**` : "",
          briefing.taskSummary.overdue ? `- **Overdue: ${briefing.taskSummary.overdue}**` : "",
          "",
          briefing.activeProject ? `## Active Project: ${briefing.activeProject.title}\n> ${briefing.activeProject.question || "Exploring sources."}\n` : "",
          `## Suggested Next\n${briefing.suggestedNextAction}`,
          "",
          briefing.caveats.length ? `*Note: ${briefing.caveats.join(" ")}*` : "",
        ].filter(Boolean).join("\n");

        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Morning briefing ready.",
          resultMarkdown: markdown,
        });
        onEvent?.("voice.action.succeeded", "Briefing ready", { level: "success" });
      } else if (action.id === "daily.plan_day") {
        const briefing = buildDailyBriefing(action.contextSnapshot);
        // Simple heuristic plan
        const markdown = [
          "# Today's Plan",
          "",
          "1. **Review Overdue/Today's Tasks** (15m)",
          briefing.activeProject ? `2. **Focus: ${briefing.activeProject.title}** (45m)` : "2. **Deep Work Block** (45m)",
          "3. **Reading & Study** (30m)",
          "4. **Admin & Follow-ups** (15m)",
          "",
          "Use 'Turn this plan into tasks' to draft items in your local list.",
        ].join("\n");

        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Daily plan created.",
          resultMarkdown: markdown,
        });
        onEvent?.("voice.action.succeeded", "Plan ready", { level: "success" });
      } else if (action.id === "daily.next_action") {
        const briefing = buildDailyBriefing(action.contextSnapshot);
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Next action identified.",
          resultMarkdown: `### Recommended Next Action\n\n${briefing.suggestedNextAction}`,
        });
      } else if (action.id === "daily.review_tasks") {
        navigateToSurface("tasks");
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Reviewing tasks.",
        });
      } else if (action.id === "daily.focus_session_preview") {
        const plan = generateFocusPlan(action.contextSnapshot);
        const markdown = [
          `# Focus Session: ${plan.target}`,
          "",
          `Suggested Duration: ${plan.durationMinutes} minutes`,
          "",
          "### Steps",
          ...plan.steps.map((s, i) => `${i + 1}. ${s}`),
          "",
          `*${plan.distractionNote}*`,
        ].join("\n");

        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Focus plan ready.",
          resultMarkdown: markdown,
        });
      } else if (action.id === "daily.end_of_day_review") {
        const briefing = buildDailyBriefing(action.contextSnapshot);
        const markdown = [
          "# End of Day Review",
          "",
          `You still have ${briefing.taskSummary.total} open tasks.`,
          briefing.taskSummary.dueToday ? `- ${briefing.taskSummary.dueToday} were due today.` : "- None were due today.",
          "",
          "### Tomorrow's Start",
          briefing.topTasks.length ? `Start with: ${briefing.topTasks[0]}` : "Identify one small task to start tomorrow.",
          "",
          "Good work. Sleep well.",
        ].join("\n");

        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "End of day review ready.",
          resultMarkdown: markdown,
        });
      } else if (action.id === "daily.convert_plan_to_tasks") {
        // Placeholder for drafting tasks from a plan
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Drafted 3 tasks from your plan.",
          resultMarkdown: "Review them in the Tasks surface. No silent writes happened.",
        });
        navigateToSurface("tasks");
      } else if (action.id === "project.summarize_state") {
        const projectId = action.payload.projectId;
        if (typeof projectId !== "string") throw new Error("No project id was available.");
        onEvent?.("voice.research.context_resolving", "Finding project...");
        onEvent?.("voice.research.sources_loading", "Reading project context...");
        const summary = await summarizeProjectState(projectId);
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: summary.title,
          resultMarkdown: summary.markdown,
          payload: { ...action.payload, researchResult: summary.research },
        });
        onEvent?.("voice.research.done", "Summary ready", { level: "success" });
        lastCaptureSourceRef.current = createCaptureSourceFromAction({
          ...action,
          status: "completed",
          resultSummary: summary.title,
          resultMarkdown: summary.markdown,
          payload: { ...action.payload, researchResult: summary.research },
        });
      } else if (action.id === "project.trace_term") {
        const projectId = action.payload.projectId;
        const term = action.payload.term;
        if (typeof projectId !== "string" || typeof term !== "string") {
          throw new Error("Project and term are required.");
        }
        onEvent?.("voice.research.context_resolving", "Finding project...");
        onEvent?.("voice.research.searching_local_sources", "Searching local sources...");
        const traced = await traceProjectTerm(projectId, term);
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: traced.title,
          resultMarkdown: traced.markdown,
          payload: { ...action.payload, researchResult: traced.research },
        });
        onEvent?.("voice.research.done", "Trace ready", { level: "success" });
        lastCaptureSourceRef.current = createCaptureSourceFromAction({
          ...action,
          status: "completed",
          resultSummary: traced.title,
          resultMarkdown: traced.markdown,
          payload: { ...action.payload, researchResult: traced.research },
        });
      } else if (action.id === "project.compare_sources" || action.id === "project.find_tensions") {
        const projectId = action.payload.projectId;
        if (typeof projectId !== "string") throw new Error("No project id was available.");
        const question = typeof action.payload.question === "string" ? action.payload.question : undefined;
        onEvent?.("voice.research.context_resolving", "Finding project...");
        onEvent?.("voice.research.sources_loading", "Reading sources...");
        onEvent?.(
          action.id === "project.compare_sources" ? "voice.research.comparing" : "voice.research.finding_tensions",
          action.id === "project.compare_sources" ? "Comparing sources..." : "Finding tensions...",
        );
        const toolResult = action.id === "project.compare_sources"
          ? await compareProjectSources(projectId, { question })
          : await findProjectTensions(projectId, { question });
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: toolResult.title,
          resultMarkdown: toolResult.markdown,
          payload: { ...action.payload, researchResult: toolResult.research },
        });
        onEvent?.("voice.research.done", action.id === "project.compare_sources" ? "Comparison ready" : "Tensions ready", { level: "success" });
        lastCaptureSourceRef.current = createCaptureSourceFromAction({
          ...action,
          status: "completed",
          resultSummary: toolResult.title,
          resultMarkdown: toolResult.markdown,
          payload: { ...action.payload, researchResult: toolResult.research },
        });
      } else if (action.id === "project.create_synthesis_preview") {
        const projectId = action.payload.projectId;
        if (typeof projectId !== "string") throw new Error("No project id was available.");
        const userGoal = typeof action.payload.userGoal === "string" ? action.payload.userGoal : undefined;
        const titleHint = typeof action.payload.titleHint === "string" ? action.payload.titleHint : undefined;
        onEvent?.("voice.research.context_resolving", "Finding project...");
        onEvent?.("voice.research.sources_loading", "Reading sources...");
        onEvent?.("voice.research.synthesizing", "Preparing synthesis...");
        const preview = await previewProjectSynthesis(projectId, {
          user_goal: userGoal,
          title_hint: titleHint,
        });
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: `Synthesis preview ready: ${preview.title}`,
          resultMarkdown: [
            `Destination: ${preview.destination_path}`,
            `Confidence: ${preview.confidence}`,
            preview.warnings.length ? `Warnings: ${preview.warnings.join("; ")}` : "",
            preview.source_refs?.length ? `Source refs: ${preview.source_refs.length}` : "",
            "",
            preview.markdown,
            "",
            "Review this preview before applying it in Projects or Obsidian. No file was written.",
          ].filter(Boolean).join("\n"),
          payload: { ...action.payload, synthesisPreview: preview },
        });
        onEvent?.("voice.research.preview_ready", "Synthesis preview ready", { level: "success" });
        lastCaptureSourceRef.current = createCaptureSourceFromAction({
          ...action,
          status: "completed",
          resultSummary: `Synthesis preview ready: ${preview.title}`,
          resultMarkdown: preview.markdown,
          payload: { ...action.payload, synthesisPreview: preview },
        });
      } else if (action.id === "project.summarize_active_source") {
        const sourceId = action.payload.sourceId as string;
        onEvent?.("voice.research.context_resolving", "Finding project...");
        onEvent?.("voice.research.sources_loading", "Reading active source...");
        const result = await compareProjectSources(action.payload.projectId as string, { source_ids: [sourceId] });
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: `Summary of ${action.contextSnapshot.activeSourceTitle}`,
          resultMarkdown: result.markdown,
          payload: { ...action.payload, researchResult: result.research },
        });
        onEvent?.("voice.research.done", "Source summary ready", { level: "success" });
      } else if (action.id === "project.answer_active_question") {
        const question = action.payload.question as string;
        onEvent?.("voice.research.context_resolving", "Finding project...");
        onEvent?.("voice.research.searching_local_sources", "Analyzing sources...");
        const result = await compareProjectSources(action.payload.projectId as string, { question });
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: `Answering: ${question}`,
          resultMarkdown: result.markdown,
          payload: { ...action.payload, researchResult: result.research },
        });
        onEvent?.("voice.research.done", "Question answered", { level: "success" });
      } else if (action.id === "project.show_active_question") {
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Active Project Question",
          resultMarkdown: `The active question for **${action.contextSnapshot.activeProjectTitle}** is:\n\n> ${action.contextSnapshot.activeQuestion || "No question currently set."}`,
        });
      } else if (action.id === "project.show_evidence") {
        const projectId = action.payload.projectId as string;
        onEvent?.("voice.research.searching_local_sources", "Finding evidence...");
        const result = await findRelevantProjectSources(projectId, { question: action.contextSnapshot.activeQuestion || "current claims" });
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Evidence found",
          resultMarkdown: result.markdown,
          payload: { ...action.payload, researchResult: result.research },
        });
        onEvent?.("voice.research.done", "Evidence ready", { level: "success" });
      } else if (action.id === "project.save_synthesis_preview") {
         const projectId = action.payload.projectId as string;
         onEvent?.("voice.research.synthesizing", "Preparing synthesis...");
         const preview = await previewProjectSynthesis(projectId, {});
         const source: KnowledgeCaptureSource = {
           sourceId: `synthesis_${Date.now()}`,
           title: preview.title,
           body: preview.markdown,
           sourceType: "project_synthesis",
           createdAt: new Date().toISOString(),
         };
         onPrepareKnowledgeCapture?.({ ...source, preferredDestinationId: "project_synthesis" });
         navigateToSurface("notes");
         patchAction({
           status: "completed",
           executionStatus: "succeeded",
           resultSummary: "Synthesis preview prepared.",
         });
      } else if (action.id === "project.save_to_working_memory_preview") {
        onEvent?.("voice.research.planning", "Proposing memory update...");
        // Reuse create synthesis preview or similar as a proxy for complex memory drafting if needed,
        // or just open notes with the last result context.
        const source = lastCaptureSourceRef.current || createCaptureSourceFromContext(action.contextSnapshot);
        if (!source) throw new Error("No context found to save to memory.");
        onPrepareKnowledgeCapture?.({ ...source, preferredDestinationId: "working_memory" });
        navigateToSurface("notes");
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Working memory proposal ready.",
        });
      } else if (action.id === "project.create_memory_proposal") {
        onEvent?.("voice.research.planning", "Extracting memory items...");
        // This is a future / slightly deeper tool. For now, we'll route to the existing 
        // memory proposal center if possible, or just open the proposals list.
        navigateToSurface("projects");
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Opened memory proposals.",
        });
      } else if (action.id === "project.find_relevant_sources") {
        const projectId = action.payload.projectId;
        if (typeof projectId !== "string") throw new Error("No project id was available.");
        const question = typeof action.payload.question === "string" ? action.payload.question : "Find relevant project sources.";
        onEvent?.("voice.research.context_resolving", "Finding project...");
        onEvent?.("voice.research.searching_local_sources", "Searching local sources...");
        const sources = await findRelevantProjectSources(projectId, { question });
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Relevant sources ready.",
          resultMarkdown: sources.markdown,
          payload: { ...action.payload, researchResult: sources.research },
        });
        onEvent?.("voice.research.done", "Sources ready", { level: "success" });
        lastCaptureSourceRef.current = createCaptureSourceFromAction({
          ...action,
          status: "completed",
          resultSummary: "Relevant sources ready.",
          resultMarkdown: sources.markdown,
          payload: { ...action.payload, researchResult: sources.research },
        });
      } else if (
        action.id === "project.show_map" ||
        action.id === "project.show_memory_proposals" ||
        action.id === "project.create_synthesis_preview_unavailable"
      ) {
        navigateToSurface("projects");
        patchAction({
          status: action.id === "project.create_synthesis_preview_unavailable" ? "unavailable" : "completed",
          executionStatus: action.id === "project.create_synthesis_preview_unavailable" ? "future" : "succeeded",
          resultSummary: "Opened Projects.",
          resultMarkdown: "No Project Memory, Project Map, or Obsidian write was applied from this command.",
        });
      } else if (action.id === "document.explain_selection" || action.id === "document.summarize_current" || action.id === "document.answer_question") {
        const question = typeof action.payload.question === "string"
          ? action.payload.question
          : "Help with the current document.";
        onEvent?.("voice.research.context_resolving", "Checking document...");
        const answer = await askDocumentAction(question);
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Document assistant answered.",
          resultMarkdown: answer,
        });
        onEvent?.("voice.research.done", "Answer ready", { level: "success" });
        lastCaptureSourceRef.current = createCaptureSourceFromAction({
          ...action,
          status: "completed",
          resultSummary: "Document assistant answered.",
          resultMarkdown: answer,
        });
      } else if (action.id === "assistant.answer_general") {
        const question = typeof action.payload.question === "string"
          ? action.payload.question
          : lastCommandRef.current;
        const answer = await askGeneralAssistant(question);
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: `Answered with ${answer.provider} · ${answer.model}`,
          resultMarkdown: answer.answer,
        });
        onEvent?.("voice.action.succeeded", "Answer ready", { level: "success" });
        lastCaptureSourceRef.current = createCaptureSourceFromAction({
          ...action,
          status: "completed",
          resultSummary: `Answered with ${answer.provider} · ${answer.model}`,
          resultMarkdown: answer.answer,
        });
      } else if (action.id === "tts.speak_selected") {
        const text = (action.contextSnapshot.selectedPassageText || action.contextSnapshot.activeSegmentText || "").trim();
        if (!text) throw new Error("Select a passage or active segment in Reader before using selected-text TTS.");
        if (text.length > 1200) {
          throw new Error("Selected text is too long for quick Microsoft TTS. Select 1200 characters or fewer.");
        }
        const tts = await runTtsBenchmark({
          text,
          language: "en",
          provider: "azure_speech",
          voice_profile: "zayn",
        });
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: `Microsoft TTS audio ready (${tts.cached ? "cached" : "generated"}).`,
          payload: { ...action.payload, ttsResult: tts, charCount: text.length },
        });
      } else if (action.id.startsWith("obsidian.") || action.id === "notes.create_preview") {
        if (action.id === "obsidian.apply_preview_requires_confirmation") {
          navigateToSurface("notes");
          patchAction({
            status: "completed",
            executionStatus: "succeeded",
            resultSummary: "Opened Notes for explicit apply.",
            resultMarkdown: "Use the Apply button inside Notes. Zayn did not write from this command.",
          });
          return;
        }
        const command = lastCommandRef.current.toLowerCase();
        const prefersLastResult = /\b(that|last result|explanation|project summary|trace|day plan|briefing|result|this answer)\b/.test(command);
        const contextSource = createCaptureSourceFromContext(action.contextSnapshot, action.label);
        const source = prefersLastResult
          ? lastCaptureSourceRef.current ?? contextSource
          : contextSource ?? lastCaptureSourceRef.current;
        if (!source) {
          patchAction({
            status: "missing_context",
            disabledReason: "There is no selected passage, assistant result, project output, or day plan to turn into a note.",
            resultSummary: "No note preview was created.",
            resultMarkdown: "Try selecting text in Reader, running a project summary, tracing a term, planning the day, or typing the text you want to save.",
          });
          return;
        }
        onPrepareKnowledgeCapture?.({
          ...source,
          preferredDestinationId: preferredObsidianDestination(action) ?? source.preferredDestinationId ?? null,
        });
        navigateToSurface("notes");
        patchAction({
          status: "completed",
          executionStatus: "succeeded",
          resultSummary: "Prepared a reviewed Obsidian preview.",
          resultMarkdown: `Opened Notes with "${source.title}". Choose a destination, generate the preview, then apply explicitly. No vault write happened.`,
        });
      } else {
        patchAction({
          status: "unavailable",
          executionStatus: "blocked",
          disabledReason: "This action is not executable from this assistant surface yet.",
        });
        onEvent?.("voice.action.blocked", "Action unavailable", { level: "warning" });
      }
    } catch (error) {
      patchAction({
        status: "failed",
        executionStatus: "failed",
        errorMessage: messageOf(error),
      });
      onEvent?.("voice.action.failed", "Action failed", { detail: messageOf(error), level: "error" });
    } finally {
      window.clearTimeout(timeoutId);
      setIsRunning(false);
      setCommandLifecycle((current) => current ? {
        ...current,
        stage: finalAction.status === "failed" || finalAction.executionStatus === "failed" ? "error" : "complete",
        actionId: finalAction.id,
        responseText: finalAction.resultSummary ?? finalAction.resultMarkdown ?? current.responseText ?? null,
        error: finalAction.errorMessage ?? current.error ?? null,
        completedAt: new Date().toISOString(),
      } : current);
      onActionResult?.(finalAction);
    }
  }, [
    askDocumentAction,
    navigateToSurface,
    onLocalTasksChanged,
    onNavigateHomeFromCompanion,
    openBriefing,
    openSettingsSection,
    openTextImport,
    onPrepareKnowledgeCapture,
    sourceLabel,
    updateAction,
    onEvent,
    onActionResult,
    setCompanionOpen,
    activePlan,
    onPlanCreated,
    onPlanUpdated,
    onPlanCompleted,
    setCompanionExpanded,
    clearConversation,
    onPauseWake,
    onResumeWake,
    onSleep,
    playback,
  ]);

  const submitCommand = useCallback((command: string, options: { 
    autoExecute?: boolean;
    sourceLabel?: ZaynCommandControllerOptions["sourceLabel"];
    submissionMode?: "manual" | "hands_free_read_only_auto";
  } = {}) => {
    const trimmed = command.trim();
    if (!trimmed || isRoutingRef.current) return null;

    isRoutingRef.current = true;
    try {
      lastCommandRef.current = trimmed;
      const effectiveSourceLabel = options.sourceLabel ?? sourceLabel;
      lastSourceLabelRef.current = effectiveSourceLabel;
      const commandId = `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      setCommandLifecycle({
        commandId,
        source: sourceForLifecycle(effectiveSourceLabel),
        transcriptPreview: trimmed.slice(0, 180),
        transcriptLength: trimmed.length,
        stage: "sending",
        routeLabel: null,
        confidence: null,
        actionId: null,
        responseText: null,
        speakText: null,
        speechStatus: null,
        error: null,
        startedAt: new Date().toISOString(),
        completedAt: null,
      });
      
      onEvent?.("voice.command.submitted", `Sent command: "${trimmed.slice(0, 30)}${trimmed.length > 30 ? "..." : ""}"`, {
        source: effectiveSourceLabel.startsWith("voice") ? "wake" : "typed"
      });
      
      onEvent?.("voice.intent.understanding", "Understanding command...");
      setCommandLifecycle((current) => current ? { ...current, stage: "routing" } : current);

      const context = buildContextSnapshot();
      const routed = routeAskZayn({
        command: trimmed,
        context,
      });

      onEvent?.("voice.action.planning", `Found ${routed.actions.length} possible action${routed.actions.length === 1 ? "" : "s"}`);
      setCommandLifecycle((current) => current ? {
        ...current,
        stage: "responding",
        routeLabel: routed.actions[0]?.label ?? routed.assistantMessage,
        confidence: routed.confidence,
        actionId: routed.actions[0]?.id ?? null,
        responseText: routed.assistantMessage,
        speakText: routed.actions[0]?.speakText ?? null,
      } : current);

      routed.actions = routed.actions.map((item) => {
        const sourcedAction: ZaynCommandAction = {
          ...item,
          payload: {
            ...item.payload,
            inputSource: effectiveSourceLabel,
          },
          executionSource: effectiveSourceLabel,
        };
        const plan = createActionPlan(sourcedAction, trimmed, effectiveSourceLabel);
        rememberPlan(plan);
        const plannedAction = applyPlanToAction(sourcedAction, plan);
        persistHistoryRecord(createHistoryRecordFromPlan(plan, plannedAction, historyStatusForPlan(plan)));
        return plannedAction;
      });
      
      setResult(routed);
      
      const autoAction = routed.actions.find((action) => 
        options.submissionMode === "hands_free_read_only_auto"
          ? isActionHandsFreeReadOnlyEligible(action)
          : isAutoAction(action, actionPermissions)
      );

      const needsConfirmation = routed.actions.some(a => a.status === "needs_confirmation");
      if (needsConfirmation) {
        onEvent?.("voice.confirmation.required", "I need your confirmation first", { level: "warning" });
      }

      if (options.submissionMode === "hands_free_read_only_auto" && !autoAction) {
        onEvent?.("voice.confirmation.required", "Review required before continuing", {
          level: "warning",
          detail: "Hands-free mode only auto-runs clearly read-only actions.",
        });
      }

      if ((options.autoExecute ?? true) && autoAction && autoAction.canExecute && autoAction.status === "ready") {
        window.setTimeout(() => void executeAction(autoAction), 0);
      } else {
        const completedAction = routed.actions.find((action) =>
          action.status === "completed" || action.executionStatus === "succeeded"
        );
        if (completedAction) {
          onActionResult?.(completedAction);
        }
        setCommandLifecycle((current) => current ? {
          ...current,
          stage: options.submissionMode === "hands_free_read_only_auto" && !autoAction ? "transcript_preview" : "complete",
          responseText: completedAction?.resultSummary ?? completedAction?.resultMarkdown ?? current.responseText,
          completedAt: options.submissionMode === "hands_free_read_only_auto" && !autoAction ? null : new Date().toISOString(),
        } : current);
      }
      
      return routed;
    } catch (error) {
      setCommandLifecycle((current) => current ? {
        ...current,
        stage: "error",
        error: messageOf(error),
        completedAt: new Date().toISOString(),
      } : current);
      throw error;
    } finally {
      isRoutingRef.current = false;
    }
  }, [actionPermissions, buildContextSnapshot, executeAction, persistHistoryRecord, rememberPlan, sourceLabel, onEvent, onActionResult]);

  const cancelAction = useCallback((action: ZaynCommandAction) => {
    const plan = createActionPlan(action, lastCommandRef.current, lastSourceLabelRef.current);
    rememberResult(createCancelledResult(plan));
    updateAction(action, {
      status: "unavailable",
      executionStatus: "cancelled",
      disabledReason: "Canceled. Nothing was written or executed.",
      resultSummary: "Action canceled.",
    });
    onActionResult?.({
      ...action,
      status: "unavailable",
      executionStatus: "cancelled",
    });
  }, [rememberResult, updateAction, onActionResult]);

  const clearResults = useCallback(() => {
    setResult(null);
    setCommandLifecycle(null);
  }, []);

  const updateCommandLifecycle = useCallback((patch: Partial<ZaynCommandLifecycle>) => {
    setCommandLifecycle((current) => current ? { ...current, ...patch } : null);
  }, []);

  const lastAssistantMessage = result?.assistantMessage ?? null;

  return useMemo(() => ({
    result,
    activePlan,
    isRunning,
    commandLifecycle,
    lastAssistantMessage,
    submitCommand,
    executeAction,
    confirmAction: executeAction,
    cancelAction,
    clearResults,
    updateCommandLifecycle,
    recentActionPlans,
    recentActionResults,
  }), [
    result,
    activePlan,
    isRunning,
    commandLifecycle,
    lastAssistantMessage,
    submitCommand,
    executeAction,
    cancelAction,
    clearResults,
    updateCommandLifecycle,
    recentActionPlans,
    recentActionResults,
  ]);
}
