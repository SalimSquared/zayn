import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { getTaskSummary, transcribeVoiceAudio } from "../api/client";
import { listen } from "@tauri-apps/api/event";
import { createContextSnapshot } from "../assistant/contextSnapshot";
import { evaluateHandsFreeEligibility } from "../assistant/handsFreeEligibility";
import type { ActiveSurface, SettingsTarget, ZaynCommandAction } from "../assistant/actionTypes";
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
  WakeStatusResponse,
} from "../types";
import type { VoiceTranscript } from "../voice/voiceTypes";
import type { PlaybackController } from "../usePlayback";
import { CompanionOrb, type CompanionVisualState } from "./CompanionOrb";
import { CompanionPanel } from "./CompanionPanel";
import { useWakeWordPresence } from "../voice/useWakeWordPresence";
import { voicePresencePhrases } from "../voice/voicePresencePhrases";
import { useStudyMode } from "../voice/useStudyMode";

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
  settings: LocalSettings | null;
  wakeStatus: WakeStatusResponse | null;
  wakePresence: ReturnType<typeof useWakeWordPresence>;
  studyMode: ReturnType<typeof useStudyMode>;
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
  settings,
  wakeStatus,
  wakePresence,
  studyMode,
  navigateToSurface,
  openSettingsSection,
  openTextImport,
  openBriefing,
  askDocumentAction,
  onPrepareKnowledgeCapture,
  onLocalTasksChanged,
}: CompanionShellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [command, setCommand] = useState("");
  const [taskSummary, setTaskSummary] = useState<TaskSummary | null>(null);
  const [wakeTranscript, setWakeTranscript] = useState<VoiceTranscript | null>(null);
  const [wakeStatusMessage, setWakeStatusMessage] = useState<string | null>(null);
  const [speechFeedbackStatus, setSpeechFeedbackStatus] = useState<{ label: string; error?: string | null }>({
    label: "Not started",
    error: null,
  });
  const [pttStatusMessage, setPttStatusMessage] = useState<string | null>(null);
  const [handsFreeReview, setHandsFreeReview] = useState<{ enabled: boolean; countdownMs: number; reason: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync study state to conversation session
  useEffect(() => {
    wakePresence.conversation.updateStudySession(studyMode.state.isActive ? studyMode.state : null);
  }, [studyMode.state, wakePresence.conversation.updateStudySession]);

  // Auto-expand on wake
  useEffect(() => {
    if (wakePresence.state === "wake_detected") {
      setIsOpen(true);
    }
  }, [wakePresence.state]);

  const endConversationFromVoice = useCallback((reason: "user_said_stop" | "user_said_sleep", phrase?: string) => {
    wakePresence.endConversation(reason);
    if (wakePresence.speech.isEnabled) {
      wakePresence.speech.speakShortPhrase(reason === "user_said_sleep" ? "conversationEnding" : "conversationPause").catch(console.error);
    }
    setWakeStatusMessage(phrase || "Conversation ended");
    if (studyMode.state.isActive) {
      studyMode.stopQuiz();
    }
  }, [wakePresence.endConversation, wakePresence.speech, studyMode.state.isActive, studyMode.stopQuiz]);

  // Listen for background wake controls from Tauri tray menu
  useEffect(() => {
    let unlisten: (() => void) | null = null;

    const setup = async () => {
      unlisten = await listen<string>("background-wake-control", (event) => {
        console.log("[Zayn] Received background wake control:", event.payload);
        if (event.payload === "pause") {
          wakePresence.pauseConversation();
        } else if (event.payload === "resume") {
          wakePresence.resumeConversation();
        } else if (event.payload === "sleep") {
          endConversationFromVoice("user_said_sleep", "Sleeping...");
        }
      });
    };

    setup();
    return () => {
      if (unlisten) unlisten();
    };
  }, [wakePresence.pauseConversation, wakePresence.resumeConversation, endConversationFromVoice]);

  // Handle spoken study feedback
  useEffect(() => {
    if (!studyMode.state.isActive || !wakePresence.speech.isEnabled) return;
    
    if (studyMode.state.lastFeedback) {
      wakePresence.speech.speakText(studyMode.state.lastFeedback).catch(console.error);
    } else if (studyMode.currentQuestion) {
      wakePresence.speech.speakText(studyMode.currentQuestion.text).catch(console.error);
    }
  }, [studyMode.state.isActive, studyMode.state.currentQuestionIndex, studyMode.state.lastFeedback, studyMode.currentQuestion, wakePresence.speech.isEnabled, wakePresence.speech]);

  const activeSeg = segments.find((segment) => segment.id === activeSegmentId);
  const contextSnapshot = useMemo(() => createContextSnapshot({
    activeSurface,
    document,
    selectedContext,
    activeSegmentId,
    activeSegmentText: activeSeg?.clean_tts_text ?? activeSeg?.original_text ?? null,
    activeSegmentIndex: playback.activeIndex >= 0 ? playback.activeIndex : null,
    activeProject,
    playback,
    assistantStatus,
    conversationMemory: wakePresence.conversation.buildConversationMemory(),
    taskContext: {
      openTaskCount: taskSummary?.open ?? null,
      dueTodayTaskCount: taskSummary?.due_today ?? null,
      overdueTaskCount: taskSummary?.overdue ?? null,
      nextTaskTitle: taskSummary?.next_tasks[0]?.title ?? null,
    },
  }), [activeSurface, document, selectedContext, activeSegmentId, activeSeg, playback, activeProject, assistantStatus, wakePresence.conversation, taskSummary]);

  const buildContextSnapshotSummary = useCallback((): Record<string, unknown> => {
    return {
      activeSurface: contextSnapshot.activeSurface,
      activeDocumentTitle: contextSnapshot.activeDocumentTitle,
      activeProjectTitle: contextSnapshot.activeProjectTitle,
      activeQuestion: contextSnapshot.activeQuestion,
      activeSourceTitle: contextSnapshot.activeSourceTitle,
      selectedPassageText: contextSnapshot.selectedPassageText?.slice(0, 500) ?? null,
      activeSegmentText: contextSnapshot.activeSegmentText?.slice(0, 500) ?? null,
    };
  }, [contextSnapshot]);

  const handleConversationControl = useCallback((input: string): string | null => {
    const control = wakePresence.conversation.detectControlCommand(input);
    if (!control.matched) return input;

    wakePresence.events.appendEvent("voice.turn.control_detected", control.phrase || input);

    if (control.kind === "content_after_control" && control.remainder) {
      return control.remainder;
    }

    if (control.kind === "sleep" || control.kind === "end_session") {
      endConversationFromVoice(control.exitReason === "user_said_sleep" ? "user_said_sleep" : "user_said_stop", control.phrase);
      return null;
    }

    if (control.kind === "pause") {
      wakePresence.pauseConversation();
      if (wakePresence.speech.isEnabled) {
        wakePresence.speech.speakShortPhrase("conversationPause").catch(console.error);
      }
      return null;
    }

    if (control.kind === "resume") {
      wakePresence.resumeConversation();
      return null;
    }

    if (control.kind === "stop_speaking") {
      wakePresence.stopCurrentSpeech();
      return null;
    }

    if (control.kind === "cancel_turn") {
      wakePresence.pauseConversation();
      setWakeStatusMessage("Cancelled.");
      return null;
    }

    return input;
  }, [wakePresence.conversation, wakePresence.events, endConversationFromVoice, wakePresence.pauseConversation, wakePresence.speech, wakePresence.resumeConversation, wakePresence.stopCurrentSpeech]);

  const handleEvent = useCallback((type: string, label: string, options?: any) => {
    wakePresence.events.appendEvent(type as any, label, options);

    // Spoken responses for early action milestones
    if (wakePresence.speech.isEnabled) {
      if (type === "voice.confirmation.required") {
        wakePresence.speech.speakShortPhrase("clarificationConfirmation").catch(console.error);
      }
    }
  }, [wakePresence.events, wakePresence.speech]);

  const handleActionResult = useCallback((action: ZaynCommandAction) => {
    const providerLabel = settings?.tts.provider === "cartesia" ? "Cartesia" : settings?.tts.provider === "azure_speech" ? "Azure" : "";
    
    if (wakePresence.speech.isEnabled) {
      setSpeechFeedbackStatus({ label: "Speaking", error: null });
      commandController.updateCommandLifecycle({ 
        speechStatus: "speaking",
        speechProvider: providerLabel 
      });
    } else {
      setSpeechFeedbackStatus({ label: "Spoken feedback off", error: null });
      commandController.updateCommandLifecycle({ 
        speechStatus: "off",
        speechProvider: providerLabel
      });
    }

    wakePresence.speakActionResult(action)
      .then((phrase) => {
        if (phrase) {
          setSpeechFeedbackStatus({ label: `Spoke: ${phrase}${providerLabel ? ` (${providerLabel})` : ""}`, error: null });
          commandController.updateCommandLifecycle({ speechStatus: "complete" });
        } else if (wakePresence.speech.isEnabled && wakePresence.speech.isProviderReady) {
          setSpeechFeedbackStatus({ label: "No spoken summary for this result.", error: null });
        } else if (wakePresence.speech.isEnabled && !wakePresence.speech.isProviderReady) {
          setSpeechFeedbackStatus({ label: `Speech not ready: ${wakePresence.speechProviderStatus?.reason || "Check settings"}`, error: null });
          commandController.updateCommandLifecycle({ speechStatus: "error" });
        }
      })
      .catch((error) => {
        const msg = error instanceof Error ? error.message : String(error);
        setSpeechFeedbackStatus({ label: "Speech error", error: msg });
        commandController.updateCommandLifecycle({ speechStatus: "error", error: msg });
      });
    
    // Study mode integration
    if (action.id === "study.quiz_me" && action.executionStatus === "succeeded") {
      const sourceText = contextSnapshot.selectedPassageText || contextSnapshot.activeSegmentText || "";
      const sourceTitle = contextSnapshot.activeDocumentTitle || "Current reading";
      const sourceType = contextSnapshot.selectedPassageText ? "selection" : "segment";
      studyMode.startQuiz(sourceText, sourceTitle, sourceType);
    } else if (action.id === "study.stop_quiz") {
      studyMode.stopQuiz();
    } else if (action.id === "study.next_question") {
      studyMode.nextQuestion();
    } else if (action.id === "study.give_hint") {
      if (wakePresence.speech.isEnabled && studyMode.currentQuestion) {
        wakePresence.speech.speakText(`Hint: ${studyMode.currentQuestion.hint}`).catch(console.error);
      }
    }
  }, [wakePresence.speech.isEnabled, wakePresence, contextSnapshot, studyMode]);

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
    onEvent: handleEvent,
    onActionResult: handleActionResult,
    playback,
    setCompanionOpen: (open) => setIsOpen(open),
    setCompanionExpanded: (expanded) => setIsExpanded(expanded),
    clearConversation: () => {
      wakePresence.conversation.endSession("user_said_stop");
      setWakeStatusMessage("Conversation cleared.");
    },
    onPauseWake: () => wakePresence.pauseConversation(),
    onResumeWake: () => wakePresence.resumeConversation(),
    onSleep: () => endConversationFromVoice("user_said_sleep", "Sleeping..."),
    onPlanCreated: (plan) => {
       if (wakePresence.speech.isEnabled) {
         wakePresence.speech.speakText(plan.speechSummary).catch(console.error);
       }
    },
    onPlanUpdated: () => {
       // Optional spoken updates per step
    },
    onPlanCompleted: () => {
       if (wakePresence.speech.isEnabled) {
         wakePresence.speech.speakText("Plan complete.").catch(console.error);
       }
    },
  });

  const submitCommand = useCallback((
    nextCommand?: string,
    sourceLabel: "typed_companion" | "voice_companion" = "typed_companion",
    submissionMode: "manual" | "hands_free_read_only_auto" = "manual",
  ) => {
    let commandToSubmit = nextCommand ?? command;
    if (!commandToSubmit.trim()) return;
    
    // Check if answering a quiz question
    if (studyMode.state.isActive && !studyMode.state.lastAnswer && sourceLabel === "voice_companion") {
       studyMode.answerQuestion(commandToSubmit);
       // We still submit to controller so it shows up in history and potentially gets LLM feedback later
    }

    if (sourceLabel === "voice_companion") {
      const controlledCommand = handleConversationControl(commandToSubmit);
      if (!controlledCommand) {
        setCommand("");
        return;
      }
      commandToSubmit = controlledCommand;
      if (wakePresence.conversation.session) {
        wakePresence.conversation.registerReviewedTranscript(commandToSubmit);
      } else if (settings?.voice_presence?.conversation_mode?.enabled) {
        wakePresence.conversation.registerTurnStart("push_to_talk", {
          activeSurface,
          activeDocumentTitle: contextSnapshot.activeDocumentTitle,
          activeProjectTitle: contextSnapshot.activeProjectTitle,
          activeProjectId: contextSnapshot.activeProjectId,
          selectedPassagePreview: contextSnapshot.selectedPassageText?.slice(0, 220),
          lastResultSummary: wakePresence.lastResultContext?.lastResultSummary,
          lastActionId: wakePresence.lastResultContext?.lastActionId,
          lastPlanId: wakePresence.lastResultContext?.lastPlanId,
        });
        wakePresence.conversation.registerReviewedTranscript(commandToSubmit);
      }
    }
    setCommand(commandToSubmit);
    commandController.submitCommand(commandToSubmit, { sourceLabel, submissionMode });
    setCommand("");
  }, [command, studyMode, handleConversationControl, wakePresence.conversation, settings?.voice_presence?.conversation_mode?.enabled, activeSurface, contextSnapshot, wakePresence.lastResultContext, commandController]);

  const handleWakeTranscriptSend = useCallback((transcript: string) => {
    const controlledTranscript = handleConversationControl(transcript);
    if (!controlledTranscript) {
      setWakeTranscript(null);
      setHandsFreeReview(null);
      return;
    }
    wakePresence.conversation.registerReviewedTranscript(controlledTranscript);
    submitCommand(controlledTranscript, "voice_companion", handsFreeReview?.enabled ? "hands_free_read_only_auto" : "manual");
    setWakeTranscript(null);
    setHandsFreeReview(null);
    wakePresence.resetToListening();
  }, [handleConversationControl, wakePresence.conversation, submitCommand, handsFreeReview?.enabled, wakePresence.resetToListening]);

  const handleWakeTranscriptCancel = useCallback(() => {
    setWakeTranscript(null);
    setHandsFreeReview(null);
    wakePresence.conversation.updateState("paused");
    wakePresence.resetToListening();
  }, [wakePresence.conversation, wakePresence.resetToListening]);

  const handleWakeTranscriptRequireReview = useCallback(() => {
    setHandsFreeReview((current) => current ? { ...current, enabled: false, reason: "Manual review required." } : current);
  }, []);

  // Handle transcription when wake or follow-up command capture completes
  useEffect(() => {
    const isInitial = wakePresence.state === "command_captured";
    const isFollowUp = wakePresence.state === "followup_transcribing";
    
    if (!wakePresence.audioBlob || (!isInitial && !isFollowUp)) return;
    
    // We already set transcribing state in useWakeWordPresence for follow-up,
    // but we need to do it for initial here if not already done.
    if (isInitial) {
      wakePresence.setState("transcribing");
    }

    let cancelled = false;
    const acks = voicePresencePhrases.commandAcknowledgements;
    const ack = acks[Math.floor(Math.random() * acks.length)];
    
    setWakeStatusMessage(ack);
    setIsOpen(true); // Ensure companion is open to show the result

    const source = isFollowUp ? "wake_followup" : "wake_command";

    transcribeVoiceAudio(wakePresence.audioBlob, {
      source,
      surface: activeSurface,
      mimeType: wakePresence.mimeType,
      contextSnapshotSummary: {
        ...buildContextSnapshotSummary(),
        lastVoiceResult: wakePresence.lastResultContext,
        conversation: wakePresence.conversation.buildConversationContextForNextTurn(),
        conversationMemory: wakePresence.conversation.buildConversationMemory(),
      },
    }).then((res) => {
      if (cancelled) return;
      if (res.status !== "ok" && res.status !== "completed") {
        setWakeStatusMessage(`Transcription failed: ${res.user_message || "Unknown error"}`);
        wakePresence.setState("error");
        return;
      }

      if (!res.text.trim()) {
        setWakeStatusMessage("I couldn't hear you clearly. Please try again.");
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
        source: source as any,
        surface: activeSurface,
        status: "ready",
      };

      setWakeTranscript(nextTranscript);
      wakePresence.conversation.registerTranscript(res.text);
      const eligibility = evaluateHandsFreeEligibility({
        transcript: res.text,
        context: contextSnapshot,
        settings: settings?.voice_presence?.conversation_mode ?? null,
        session: wakePresence.conversation.session,
      });
      const countdownMs = settings?.voice_presence?.conversation_mode?.hands_free_review_countdown_ms ?? 3000;
      setHandsFreeReview(eligibility.eligible ? {
        enabled: true,
        countdownMs,
        reason: eligibility.reason,
      } : {
        enabled: false,
        countdownMs,
        reason: eligibility.reason,
      });
      setWakeStatusMessage(null);
      wakePresence.setState(isFollowUp ? "followup_preview" : "transcript_ready");
    }).catch(err => {
      if (cancelled) return;
      setWakeStatusMessage(`Transcription error: ${err.message || String(err)}`);
      wakePresence.setState("error");
    });

    return () => { cancelled = true; };
  }, [wakePresence.audioBlob, wakePresence.state, activeSurface, wakePresence.lastResultContext, wakePresence.mimeType, settings?.voice_presence?.conversation_mode, wakePresence.conversation, wakePresence.setState, wakePresence.resetToListening, buildContextSnapshotSummary, contextSnapshot]);

  const visualState: CompanionVisualState = commandController.isRunning || wakePresence.state === "transcribing" || wakePresence.state === "followup_transcribing"
    ? "thinking"
      : wakePresence.state === "wake_detected" || wakePresence.state === "greeting" || wakePresence.state === "speaking" || wakePresence.state === "result_speaking"
      ? "speaking"
      : wakePresence.isListening || wakePresence.state === "command_listening" || wakePresence.state === "speech_detected" || wakePresence.state === "endpoint_waiting" || wakePresence.state === "followup_listening" || wakePresence.state === "followup_speech_detected" || wakePresence.state === "followup_endpoint_waiting"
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
    
    const fetchTasks = () => {
      getTaskSummary()
        .then((summary) => {
          if (!cancelled) setTaskSummary(summary.summary);
        })
        .catch(() => {
          if (!cancelled) setTaskSummary(null);
        });
    };

    fetchTasks();
    const interval = window.setInterval(fetchTasks, 30000); // Polling every 30s when open

    return () => {
      cancelled = true;
      window.clearInterval(interval);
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
    const { state, setupStatus } = wakePresence;
    
    if (studyMode.state.isActive) {
      return `Study Mode · Q${studyMode.state.currentQuestionIndex + 1}`;
    }

    if (state === "speaking" || state === "greeting" || state === "wake_detected") {
      return "Heard you";
    }
    if (state === "result_speaking") return "Answering...";
    if (state === "command_listening") return "Go ahead...";
    if (state === "speech_detected") return "Listening...";
    if (state === "endpoint_waiting" || state === "command_captured") return "Finishing...";
    if (state === "followup_listening") return "Listening for follow-up...";
    if (state === "followup_speech_detected") return "Listening...";
    if (state === "followup_endpoint_waiting") return "Finishing...";
    if (state === "paused") return "Conversation paused";
    if (state === "transcribing" || state === "followup_transcribing") return "Transcribing...";
    if (state === "transcript_ready" || state === "followup_preview") return "Check transcript";
    if (state === "error") return "Voice capture issue";

    if (!setupStatus.isReady && settings?.voice_presence?.mode === "in_app_wake") {
      const firstMissing = setupStatus.steps.find(s => s.status !== ("complete" as string) && s.status !== ("warning" as string));
      return firstMissing ? firstMissing.label : "Voice setup needed";
    }

    if (wakePresence.isListening) {
      return settings?.voice_presence?.wake_provider === "manual_test"
        ? "Manual wake trigger active"
        : `Listening for "${settings?.voice_presence?.wake_phrase || "Hey Zayn"}"`;
    }
    if (isOpen) return "Companion open";
    if (document) return "Use current context";
    return "Companion";
  }

  return (
    <div
      className={`companion-shell${workspaceOpen ? " workspace-open" : ""}${isOpen ? " expanded" : ""}${isExpanded ? " full-width" : ""}`}
      data-companion-open={isOpen ? "true" : "false"}
    >
      {isOpen && (
        <CompanionPanel
          activeSurface={activeSurface}
          contextSnapshot={contextSnapshot}
          command={command}
          result={commandController.result}
          commandLifecycle={commandController.commandLifecycle}
          speechStatus={{
            enabled: wakePresence.speech.isEnabled,
            label: wakePresence.speech.isEnabled
              ? speechFeedbackStatus.label
              : "Spoken feedback off",
            error: speechFeedbackStatus.error,
          }}
          helperCopy={helperCopy()}
          wakeTranscript={wakeTranscript}
          wakeStatus={wakeStatusMessage ?? pttStatusMessage}
          voiceEvents={wakePresence.events.events}
          handsFreeReview={handsFreeReview}
          inputRef={inputRef}
          onCommandChange={setCommand}
          onCommandSubmit={submitCommand}
          onVoiceCommandSubmit={(transcript) => submitCommand(transcript, "voice_companion")}
          onVoiceLifecycleStatus={(status) => setPttStatusMessage(status.message)}
          onWakeTranscriptSend={handleWakeTranscriptSend}
          onWakeTranscriptCancel={handleWakeTranscriptCancel}
          onWakeTranscriptRequireReview={handleWakeTranscriptRequireReview}
          conversation={wakePresence.conversation.summary ? {
            ...wakePresence.conversation.summary,
            handsFreeReadOnlyEnabled: settings?.voice_presence?.conversation_mode?.hands_free_read_only_enabled === true,
            turnTakingEnabled: settings?.voice_presence?.conversation_mode?.turn_taking_enabled !== false,
            interruptionControlsEnabled: settings?.voice_presence?.conversation_mode?.interruption_controls_enabled !== false,
            bargeInMode: settings?.voice_presence?.conversation_mode?.barge_in_mode ?? "stop_button_only",
            isSpeaking: wakePresence.speech.isSpeaking || wakePresence.state === "result_speaking" || wakePresence.state === "speaking",
            memory: wakePresence.conversation.buildConversationMemory(),
            globalWake: {
              enabled: settings?.voice_presence?.global_wake?.enabled ?? false,
              paused: wakePresence.state === "paused",
              keepAlive: settings?.voice_presence?.global_wake?.keep_app_alive_in_menu_bar ?? false,
              modelLabel: wakeStatus?.openwakeword?.model_label || settings?.voice_presence?.openwakeword?.model_label,
              modelType: wakeStatus?.openwakeword?.model_type,
            }
          } : null}
          onEndConversation={() => endConversationFromVoice("user_said_stop")}
          onPauseConversation={wakePresence.pauseConversation}
          onResumeConversation={wakePresence.resumeConversation}
          onStopSpeaking={wakePresence.stopCurrentSpeech}
          onOpenVoiceSettings={() => {
            setIsOpen(false);
            openSettingsSection("voice");
          }}
          onExecuteAction={(action) => void commandController.executeAction(action)}
          onCancelAction={commandController.cancelAction}
          onClose={() => setIsOpen(false)}
          studyMode={studyMode}
          actionPlan={commandController.activePlan}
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
