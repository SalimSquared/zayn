import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import type { LocalSettings, WakeStatusResponse } from "../types";
import { useVoiceActionEvents } from "./useVoiceActionEvents";
import { useVoicePresenceSpeech } from "./useVoicePresenceSpeech";
import { useWakeCommandCapture } from "./useWakeCommandCapture";
import { useConversationMode } from "./useConversationMode";
import type { ZaynCommandAction } from "../assistant/actionTypes";
import type { VoicePresenceState, BackgroundWakeDiagnostics, BackgroundWakeStatus } from "./voicePresenceTypes";

export function useWakeWordPresence(
  settings: LocalSettings | null,
  wakeStatus: WakeStatusResponse | null,
  options: {
    deviceId?: string;
    onStateChange?: (state: VoicePresenceState) => void;
    followupDelayMs?: number;
    followupIdleTimeoutMs?: number;
  } = {}
) {
  const { deviceId, onStateChange, followupDelayMs = 1500, followupIdleTimeoutMs = 5000 } = options;
  const events = useVoiceActionEvents();
  const conversation = useConversationMode(settings);
  
  const setupStatus = useMemo(() => {
    const steps = [
      { id: "mic", label: "Microphone Access", status: "complete" as const },
      { id: "engine", label: "Wake Engine", status: wakeStatus?.openwakeword?.ready ? "complete" as const : "pending" as const },
    ];
    const isReady = steps.every(s => s.status === "complete");
    return { isReady, steps };
  }, [wakeStatus]);

  const [state, setStateState] = useState<VoicePresenceState>(setupStatus.isReady ? "ready" : "off");
  
  const setState = useCallback((next: VoicePresenceState) => {
    setStateState(next);
    onStateChange?.(next);
  }, [onStateChange]);

  const backgroundWakeStatus = useMemo((): BackgroundWakeStatus => {
    if (!settings?.voice_presence?.global_wake?.enabled) return "off";
    if (setupStatus.isReady) {
      if (state === "paused") return "paused";
      if (state === "off") return "error";
      return "active";
    }
    if (state === "paused") return "paused";
    if (state === "wake_listening") return "active";
    if (state === "error") return "error";
    return "active";
  }, [settings?.voice_presence?.global_wake?.enabled, setupStatus, state]);

  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);
  const followupDelayRef = useRef<number | null>(null);
  const suppressSpeechEndRef = useRef(false);

  const [diagnostics, setDiagnostics] = useState<BackgroundWakeDiagnostics>({
    status: backgroundWakeStatus,
    providerReady: setupStatus.isReady,
    micLabel: settings?.voice_presence?.preferred_input_device_label,
    duplicateSuppressionCount: 0,
    focusAttemptCount: 0,
    focusFailureCount: 0,
    pollingActive: false,
    workerRunning: false,
  });

  const clearFollowupDelay = useCallback(() => {
    if (followupDelayRef.current !== null) {
      window.clearTimeout(followupDelayRef.current);
      followupDelayRef.current = null;
    }
  }, []);

  const scheduleFollowupListening = useCallback(() => {
    clearFollowupDelay();
    const delay = Math.max(0, Math.min(5000, followupDelayMs));
    followupDelayRef.current = window.setTimeout(beginFollowupListening, delay);
  }, [followupDelayMs, clearFollowupDelay]);

  const captureOptions = useMemo(() => ({
    deviceId,
    initialSilenceTimeoutMs: followupIdleTimeoutMs,
    onSpeechStarted: () => {
      if (stateRef.current === "followup_listening") {
        conversation.updateState("speech_detected");
        setState("followup_speech_detected");
        events.appendEvent("voice.followup.speech.started", "Listening...");
      } else {
        conversation.updateState("speech_detected");
        setState("speech_detected");
        events.appendEvent("voice.speech.started", "Listening...");
      }
    },
    onEndpointed: () => {
      if (stateRef.current === "followup_listening" || stateRef.current === "followup_speech_detected") {
        conversation.updateState("endpointing");
        setState("followup_endpoint_waiting");
        events.appendEvent("voice.followup.speech.ended", "Finishing...");
      } else {
        conversation.updateState("endpointing");
        setState("endpoint_waiting");
        events.appendEvent("voice.speech.ended", "Finishing...");
      }
    },
    onTimeout: () => {
      if (stateRef.current === "followup_listening" || stateRef.current === "followup_speech_detected") {
        events.appendEvent("voice.followup.timeout", "No follow-up heard");
        events.appendEvent("voice.conversation.timeout", "Conversation timed out");
        conversation.endSession("timeout");
      } else if (stateRef.current !== "transcribing" && stateRef.current !== "transcript_ready") {
        events.appendEvent("voice.sleeping", "Timed out");
        conversation.endSession("timeout");
        setState("wake_listening");
      }
    }
  }), [deviceId, followupIdleTimeoutMs, conversation, events]);

  const commandCapture = useWakeCommandCapture(captureOptions);

  const speechOptions = useMemo(() => ({
    onSpeechEnd: () => {
      if (suppressSpeechEndRef.current) {
        suppressSpeechEndRef.current = false;
        return;
      }
      if (stateRef.current === "speaking") {
        setState("command_listening");
        events.appendEvent("voice.command.listening", "Go ahead...");
        commandCapture.startCapture();
      } else if (stateRef.current === "result_speaking") {
        if (conversation.shouldKeepListening() || settings?.voice_presence?.followup_listening_enabled) {
          scheduleFollowupListening();
        } else {
          conversation.endSession("timeout");
          setState("wake_listening");
        }
      }
    },
    onSpeechInterrupted: () => {
      events.appendEvent("voice.speech.interrupted", "Stopped speaking");
    },
    onError: (err: Error) => {
      console.warn("Speech error, continuing flow", err);
      if (stateRef.current === "speaking") {
        conversation.updateState("listening");
        setState("command_listening");
        events.appendEvent("voice.command.listening", "Go ahead...");
        commandCapture.startCapture();
      } else if (stateRef.current === "result_speaking") {
        conversation.endSession("error");
        setState("wake_listening");
      }
    }
  }), [conversation, events, commandCapture, settings?.voice_presence?.followup_listening_enabled, scheduleFollowupListening]);

  const speech = useVoicePresenceSpeech({ ...speechOptions, settings });

  const beginFollowupListening = useCallback(() => {
    if (stateRef.current !== "result_speaking" && stateRef.current !== "speaking") return;
    
    conversation.updateState("listening");
    setState("followup_listening");
    events.appendEvent("voice.followup.speech.started", "Listening for follow-up...");
    commandCapture.startCapture();
  }, [commandCapture, conversation, events]);

  // Sync diagnostics
  useEffect(() => {
    setDiagnostics(prev => ({
      ...prev,
      status: backgroundWakeStatus,
      providerReady: setupStatus.isReady,
      micLabel: settings?.voice_presence?.preferred_input_device_label,
      activeModelLabel: wakeStatus?.openwakeword?.model_label,
      activeModelType: wakeStatus?.openwakeword?.model_type,
      workerRunning: wakeStatus?.openwakeword?.listening ?? false,
    }));
  }, [backgroundWakeStatus, setupStatus.isReady, settings?.voice_presence?.preferred_input_device_label, wakeStatus?.openwakeword]);

  // Handle audio capture completion
  useEffect(() => {
    if (commandCapture.audioBlob && (state === "endpoint_waiting" || state === "followup_endpoint_waiting")) {
      const isFollowUp = state === "followup_endpoint_waiting";
      conversation.updateState("transcribing");
      setState(isFollowUp ? "followup_transcribing" : "transcribing");
      
      // Speak acknowledgement if enabled
      if (speech.isEnabled) {
        speech.speakShortPhrase("commandAcknowledgements").catch(console.error);
      }
    }
  }, [commandCapture.audioBlob, state, settings, conversation, speech]);

  const speakActionResult = useCallback(async (action: ZaynCommandAction) => {
    const isVoice = action.executionSource?.startsWith("voice") || stateRef.current !== "off";
    if (!isVoice) return;

    setState("result_speaking");
    events.appendEvent("voice.result.speaking.started", "Answering...");
    
    return await speech.speakActionResultSummary(action);
  }, [events, speech]);

  const endConversation = useCallback((reason: "user_said_stop" | "user_said_sleep" | "timeout" | "error") => {
    conversation.endSession(reason);
    setState(reason === "user_said_sleep" ? "off" : "wake_listening");
  }, [conversation]);

  const pauseConversation = useCallback(() => {
    conversation.pauseSession();
    setState("paused");
  }, [conversation]);

  const resumeConversation = useCallback(() => {
    conversation.resumeSession();
    setState("wake_listening");
  }, [conversation]);

  const resetToListening = useCallback(() => {
    clearFollowupDelay();
    setState("wake_listening");
    conversation.updateState("idle");
  }, [clearFollowupDelay, conversation]);

  const stopCurrentSpeech = useCallback(() => {
    suppressSpeechEndRef.current = true;
    speech.stopSpeaking({ interrupted: true });
    setState("wake_listening");
  }, [speech]);

  const forceEndpoint = useCallback(() => {
    if (stateRef.current === "followup_listening" || stateRef.current === "followup_speech_detected") {
      conversation.updateState("endpointing");
      setState("followup_endpoint_waiting");
      events.appendEvent("voice.followup.speech.ended", "Manually ended...");
    } else {
      conversation.updateState("endpointing");
      setState("endpoint_waiting");
      events.appendEvent("voice.speech.ended", "Manually ended...");
    }
    commandCapture.stopCapture();
  }, [conversation, events, commandCapture]);

  const startManualConversation = useCallback(() => {
    clearFollowupDelay();
    conversation.startSession("push_to_talk");
    conversation.updateState("listening");
    setState("command_listening");
    events.appendEvent("voice.command.listening", "Listening...");
    // Pass 30 seconds for manual conversations so it doesn't time out immediately
    commandCapture.startCapture(30000);
  }, [clearFollowupDelay, conversation, events, commandCapture]);

  return useMemo(() => ({
    state,
    isListening: state === "wake_listening" || state === "command_listening" || state === "followup_listening" || state === "speech_detected" || state === "followup_speech_detected",
    isSpeaking: speech.isSpeaking,
    audioBlob: commandCapture.audioBlob,
    mimeType: commandCapture.mimeType,
    lastResultContext: conversation.session?.lastResultContext || null,
    events,
    speech,
    speechProviderStatus: speech.providerStatus,
    conversation,
    setupStatus,
    diagnostics,
    setState,
    endConversation,
    pauseConversation,
    resumeConversation,
    resetToListening,
    stopCurrentSpeech,
    startManualConversation,
    forceEndpoint,
    speakActionResult,
    scheduleFollowupListening,
  }), [
    state, speech, commandCapture.audioBlob, commandCapture.mimeType, conversation, events, setupStatus, 
    diagnostics, setState, endConversation, pauseConversation, resumeConversation, resetToListening, 
    stopCurrentSpeech, startManualConversation, forceEndpoint, speakActionResult, scheduleFollowupListening
  ]);
}
