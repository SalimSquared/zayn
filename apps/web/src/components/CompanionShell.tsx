import { useEffect, useRef, useState } from "react";
import { getTaskSummary, getSettings } from "../api/client";
import { createContextSnapshot } from "../assistant/contextSnapshot";
import type { ActiveSurface, SettingsTarget } from "../assistant/actionTypes";
import { useZaynCommandController } from "../assistant/useZaynCommandController";
import type {
  AssistantStatusResponse,
  DocumentSummary,
  ReaderSelection,
  Segment,
  TaskSummary,
  KnowledgeCaptureSource,
  ZaynProject,
  LocalSettings
} from "../types";
import type { PlaybackController } from "../usePlayback";
import { CompanionOrb, type CompanionVisualState } from "./CompanionOrb";
import { CompanionPanel } from "./CompanionPanel";
import { useWakeWordPresence } from "../voice/useWakeWordPresence";

interface CompanionShellProps {
  activeSurface: ActiveSurface;
  document: DocumentSummary | null;
  selectedContext: ReaderSelection | null;
  activeProject: ZaynProject | null;
  activeSegmentId: string | null;
  segments: Segment[];
  playback: PlaybackController;
  assistantStatus: AssistantStatusResponse | null;
  workspaceOpen: boolean;
  navigateToSurface: (surface: Extract<ActiveSurface, "home" | "reader" | "projects" | "notes" | "tasks">) => void;
  openSettingsSection: (target?: SettingsTarget) => void;
  openTextImport: () => void;
  openBriefing: () => void;
  askDocumentAction: (question: string) => Promise<string>;
  onPrepareKnowledgeCapture: (source: KnowledgeCaptureSource) => void;
  onLocalTasksChanged?: () => Promise<void> | void;
}

export function CompanionShell({
  activeSurface,
  document,
  selectedContext,
  activeProject,
  activeSegmentId,
  segments,
  playback,
  assistantStatus,
  workspaceOpen,
  navigateToSurface,
  openSettingsSection,
  openTextImport,
  openBriefing,
  askDocumentAction,
  onPrepareKnowledgeCapture,
  onLocalTasksChanged,
}: CompanionShellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [command, setCommand] = useState("");
  const [taskSummary, setTaskSummary] = useState<TaskSummary | null>(null);
  const [settings, setSettings] = useState<LocalSettings | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    getSettings().then(s => {
      if (active) setSettings(s);
    }).catch(console.error);
    return () => { active = false; };
  }, [isOpen]); // Re-fetch on open or mount

  const wakePresence = useWakeWordPresence(settings);

  const activeSeg = segments.find((segment) => segment.id === activeSegmentId);
  const contextSnapshot = createContextSnapshot({
    activeSurface,
    document,
    selectedContext,
    activeSegmentId,
    activeSegmentText: activeSeg?.clean_tts_text ?? activeSeg?.original_text ?? null,
    activeSegmentIndex: playback.activeIndex >= 0 ? playback.activeIndex : null,
    activeProject,
    playback,
    assistantStatus,
    taskContext: {
      openTaskCount: taskSummary?.open ?? null,
      dueTodayTaskCount: taskSummary?.due_today ?? null,
      overdueTaskCount: taskSummary?.overdue ?? null,
      nextTaskTitle: taskSummary?.next_tasks[0]?.title ?? null,
    },
  });

  const commandController = useZaynCommandController({
    sourceLabel: "typed_companion",
    buildContextSnapshot: () => contextSnapshot,
    navigateToSurface,
    openSettingsSection,
    openTextImport,
    openBriefing,
    askDocumentAction,
    onPrepareKnowledgeCapture,
    onLocalTasksChanged: async () => {
      const summary = await getTaskSummary();
      setTaskSummary(summary.summary);
      await onLocalTasksChanged?.();
    },
    onNavigateHomeFromCompanion: () => setIsOpen(false),
  });

  const visualState: CompanionVisualState = commandController.isRunning
    ? "thinking"
    : wakePresence.state === "wake_detected" || wakePresence.state === "greeting" || wakePresence.state === "speaking"
      ? "speaking"
      : wakePresence.isListening
        ? "listening"
        : isOpen
          ? "focused"
          : "idle";

  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => window.clearTimeout(focusTimer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    getTaskSummary()
      .then((summary) => {
        if (!cancelled) setTaskSummary(summary.summary);
      })
      .catch(() => {
        if (!cancelled) setTaskSummary(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  function submitCommand(nextCommand?: string, sourceLabel: "typed_companion" | "voice_companion" = "typed_companion") {
    const commandToSubmit = nextCommand ?? command;
    if (!commandToSubmit.trim()) return;
    setCommand(commandToSubmit);
    commandController.submitCommand(commandToSubmit, { sourceLabel });
    setCommand("");
  }

  function helperCopy(): string {
    if (activeSurface === "reader") {
      return "I can explain, summarize, read aloud, create note previews, or add follow-ups from this document.";
    }
    if (activeSurface === "projects") {
      return "I can help summarize, trace terms, inspect project state, or prepare note previews.";
    }
    if (activeSurface === "tasks") {
      return "I can help add follow-ups, plan the day, or review local tasks.";
    }
    if (activeSurface === "notes") {
      return "I can help prepare note previews. I will not write to Obsidian without confirmation.";
    }
    if (activeSurface === "settings") {
      return "I can help open model, voice, parsing, Obsidian, privacy, or advanced settings.";
    }
    return "Use Home's central Ask Zayn for broad commands.";
  }

  return (
    <div
      className={`companion-shell${workspaceOpen ? " workspace-open" : ""}${isOpen ? " expanded" : ""}`}
      data-companion-open={isOpen ? "true" : "false"}
    >
      {isOpen && (
        <CompanionPanel
          activeSurface={activeSurface}
          contextSnapshot={contextSnapshot}
          command={command}
          result={commandController.result}
          helperCopy={helperCopy()}
          inputRef={inputRef}
          onCommandChange={setCommand}
          onCommandSubmit={submitCommand}
          onVoiceCommandSubmit={(transcript) => submitCommand(transcript, "voice_companion")}
          onOpenVoiceSettings={() => openSettingsSection("voice")}
          onExecuteAction={(action) => void commandController.executeAction(action)}
          onCancelAction={commandController.cancelAction}
          onClose={() => setIsOpen(false)}
        />
      )}

      <button
        type="button"
        className="companion-toggle"
        onClick={() => setIsOpen((current) => !current)}
        aria-expanded={isOpen}
        aria-controls={isOpen ? "zayn-companion-panel" : undefined}
        aria-label={isOpen ? "Close Zayn Companion" : "Open Zayn Companion"}
      >
        <CompanionOrb state={visualState} isOpen={isOpen} />
        <span>
          <strong>Zayn</strong>
          <small>
            {wakePresence.state === "speaking" || wakePresence.state === "greeting"
              ? (wakePresence.lastGreeting ? `“${wakePresence.lastGreeting}”` : "Speaking...")
              : wakePresence.isListening
                ? "Listening..."
                : wakePresence.state === "error" || wakePresence.state === "unavailable"
                  ? "Wake unavailable"
                  : isOpen ? "Companion open" : document ? "Use current context" : "Companion"
            }
          </small>
        </span>
      </button>
    </div>
  );
}
