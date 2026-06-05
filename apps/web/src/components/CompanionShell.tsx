import { useEffect, useRef, useState } from "react";
import { getTaskSummary, getSettings, transcribeVoiceAudio } from "../api/client";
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
  LocalSettings,
} from "../types";
import type { VoiceTranscript } from "../voice/voiceTypes";
import type { PlaybackController } from "../usePlayback";
import { CompanionOrb, type CompanionVisualState } from "./CompanionOrb";
import { CompanionPanel } from "./CompanionPanel";
import { useWakeWordPresence } from "../voice/useWakeWordPresence";
import { voicePresencePhrases } from "../voice/voicePresencePhrases";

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
  const [wakeTranscript, setWakeTranscript] = useState<VoiceTranscript | null>(null);
  const [wakeStatus, setWakeStatus] = useState<string | null>(null);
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

  function buildContextSnapshotSummary(): Record<string, unknown> {
    return {
      activeSurface: contextSnapshot.activeSurface,
      activeDocumentTitle: contextSnapshot.activeDocumentTitle,
      activeProjectTitle: contextSnapshot.activeProjectTitle,
      activeQuestion: contextSnapshot.activeQuestion,
      activeSourceTitle: contextSnapshot.activeSourceTitle,
      selectedPassageText: contextSnapshot.selectedPassageText?.slice(0, 500) ?? null,
      activeSegmentText: contextSnapshot.activeSegmentText?.slice(0, 500) ?? null,
    };
  }

  // Handle transcription when wake command capture completes
  useEffect(() => {
    if (!wakePresence.audioBlob || wakePresence.state !== "command_captured") return;

    let cancelled = false;
    const acks = voicePresencePhrases.commandAcknowledgements;
    const ack = acks[Math.floor(Math.random() * acks.length)];
    
    setWakeStatus(ack);
    wakePresence.setState("transcribing");
    setIsOpen(true); // Ensure companion is open to show the result

    transcribeVoiceAudio(wakePresence.audioBlob, {
      source: "wake_command",
      surface: activeSurface,
      mimeType: wakePresence.mimeType,
      contextSnapshotSummary: buildContextSnapshotSummary(),
    }).then((res) => {
      if (cancelled) return;
      if (res.status !== "ok" && res.status !== "completed") {
        setWakeStatus(`Transcription failed: ${res.user_message || "Unknown error"}`);
        wakePresence.setState("error");
        return;
      }

      if (!res.text.trim()) {
        setWakeStatus("I couldn't hear you clearly. Please try again.");
        wakePresence.setState("error");
        setTimeout(() => wakePresence.resetToListening(), 3000);
        return;
      }

      const nextTranscript: VoiceTranscript = {
        id: `wake_${Date.now()}`,
        text: res.text,
        rawText: res.text,
        editedText: res.text,
        confidence: res.confidence ?? null,
        durationMs: res.duration_ms ?? 0,
        createdAt: new Date().toISOString(),
        provider: res.provider_label ?? res.provider,
        source: "wake_command",
        surface: activeSurface,
        status: "ready",
      };

      setWakeTranscript(nextTranscript);
      setWakeStatus(null);
      wakePresence.setState("transcript_ready");
    }).catch(err => {
      if (cancelled) return;
      setWakeStatus(`Transcription error: ${err.message || String(err)}`);
      wakePresence.setState("error");
    });

    return () => { cancelled = true; };
  }, [wakePresence.audioBlob, wakePresence.state, activeSurface]);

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
    onEvent: (type, label, options) => {
      wakePresence.events.appendEvent(type as any, label, options);
      
      // Spoken responses for action milestones
      if (settings?.voice_presence?.spoken_progress_enabled) {
        if (type === "voice.confirmation.required") {
          wakePresence.speech.speakShortPhrase("clarificationConfirmation").catch(console.error);
        } else if (type === "voice.action.succeeded") {
          wakePresence.speech.speakShortPhrase("completionError").catch(console.error);
        } else if (type === "voice.action.failed") {
          wakePresence.speech.speakShortPhrase("completionError").catch(console.error);
        }
      }
    }
  });

  const visualState: CompanionVisualState = commandController.isRunning || wakePresence.state === "transcribing"
    ? "thinking"
    : wakePresence.state === "wake_detected" || wakePresence.state === "greeting" || wakePresence.state === "speaking"
      ? "speaking"
      : wakePresence.isListening || wakePresence.state === "command_listening" || wakePresence.state === "speech_detected" || wakePresence.state === "endpoint_waiting"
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

  function getStatusLabel(): string {
    const { state, lastGreeting } = wakePresence;
    if (state === "speaking" || state === "greeting" || state === "wake_detected") {
      return lastGreeting ? `“${lastGreeting}”` : "Heard you";
    }
    if (state === "command_listening") return "Go ahead...";
    if (state === "speech_detected") return "Listening...";
    if (state === "endpoint_waiting" || state === "command_captured") return "Finishing...";
    if (state === "transcribing") return "Transcribing...";
    if (state === "transcript_ready") return "Check transcript";
    if (state === "error" || state === "unavailable") return "Voice capture issue";
    if (wakePresence.isListening) return "Waiting for Hey Zayn";
    if (isOpen) return "Companion open";
    if (document) return "Use current context";
    return "Companion";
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
          wakeTranscript={wakeTranscript}
          wakeStatus={wakeStatus}
          voiceEvents={wakePresence.events.events}
          inputRef={inputRef}
          onCommandChange={setCommand}
          onCommandSubmit={submitCommand}
          onVoiceCommandSubmit={(transcript) => submitCommand(transcript, "voice_companion")}
          onWakeTranscriptSend={(transcript) => {
            submitCommand(transcript, "voice_companion");
            setWakeTranscript(null);
            wakePresence.resetToListening();
          }}
          onWakeTranscriptCancel={() => {
            setWakeTranscript(null);
            wakePresence.resetToListening();
          }}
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
          <small>{getStatusLabel()}</small>
        </span>
      </button>
    </div>
  );
}
