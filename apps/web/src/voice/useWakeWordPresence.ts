import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import type { VoicePresenceState, LastVoiceResultContext, BackgroundWakeStatus, BackgroundWakeDiagnostics, WakeIgnoredReason } from "./voicePresenceTypes";
import type { LocalSettings, WakeStatusResponse } from "../types";
import { createWakeProvider } from "./wakeProviderFactory";
import { useWakeCommandCapture } from "./useWakeCommandCapture";
import { useVoiceActionEvents } from "./useVoiceActionEvents";
import { useVoicePresenceSpeech } from "./useVoicePresenceSpeech";
import { getVoiceSetupStatus } from "./voiceSetupStatus";
import type { ZaynCommandAction } from "../assistant/actionTypes";
import { useConversationMode } from "./useConversationMode";

export function useWakeWordPresence(
  settings: LocalSettings | null,
  wakeStatus: WakeStatusResponse | null = null,
  options: { onWakeDetected?: () => void } = {}
) {
  const [state, setState] = useState<VoicePresenceState>("off");
  const [lastGreeting, setLastGreeting] = useState<string | null>(null);
  const [lastResultContext, setLastResultContext] = useState<LastVoiceResultContext | null>(null);

  const enabled = settings?.voice_presence?.enabled ?? false;
  const mode = settings?.voice_presence?.mode ?? "push_to_talk";
  const deviceId = settings?.voice_presence?.preferred_input_device_id;
  const wakePhrase = settings?.voice_presence?.wake_phrase || "Hey Zayn";
  const wakeProviderId = settings?.voice_presence?.wake_provider || "manual_test";
  const conversationSettings = settings?.voice_presence?.conversation_mode;
  const followupDelayMs = conversationSettings?.followup_listen_after_speaking_ms ?? 500;
  const followupIdleTimeoutMs = conversationSettings?.followup_idle_timeout_ms ?? conversationSettings?.followup_timeout_ms ?? 10000;

  const setupStatus = useMemo(() => getVoiceSetupStatus(settings, wakeStatus), [settings, wakeStatus]);

  const provider = useMemo(() => createWakeProvider({
    providerId: wakeProviderId,
    settings,
    deviceId,
    wakePhrase,
  }), [wakeProviderId, settings, deviceId, wakePhrase]);

  const events = useVoiceActionEvents();
  const conversation = useConversationMode(settings);

  const [diagnostics, setDiagnostics] = useState<BackgroundWakeDiagnostics>({
    status: "off",
    providerReady: false,
    duplicateSuppressionCount: 0,
    focusAttemptCount: 0,
    focusFailureCount: 0,
    pollingActive: false,
    workerRunning: false,
  });

  const backgroundWakeStatus = useMemo((): BackgroundWakeStatus => {
    if (!settings?.voice_presence?.global_wake?.enabled) return "off";
    if (!setupStatus.isReady) {
      const missingModel = setupStatus.steps.find(s => s.id.includes("model") && (s.status === "error" || s.status === "missing"));
      if (missingModel) return "model_missing";
      const micIssue = setupStatus.steps.find(s => s.id === "microphone" && s.status === "error");
      if (micIssue) return "mic_unavailable";
      return "setup_required";
    }
    if (state === "paused") return "paused";
    if (state === "wake_listening") return "active";
    if (state === "error") return "error";
    return "active";
  }, [settings?.voice_presence?.global_wake?.enabled, setupStatus, state]);

  const lastDetectionTimeRef = useRef(0);
  const DETECTION_COOLDOWN_MS = 3000;

  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);
  const followupDelayRef = useRef<number | null>(null);
  const suppressSpeechEndRef = useRef(false);

  // Sync diagnostics
  useEffect(() => {
    setDiagnostics(prev => ({
      ...prev,
      status: backgroundWakeStatus,
      providerReady: setupStatus.isReady,
      micLabel: settings?.voice_presence?.preferred_input_device_label,
      activeModel: wakePhrase,
      activeModelLabel: wakeStatus?.openwakeword?.model_label || settings?.voice_presence?.openwakeword?.model_label,
      activeModelType: wakeStatus?.openwakeword?.model_type,
      pollingActive: state !== "off" && state !== "error" && state !== "unavailable",
      workerRunning: !!wakeStatus?.openwakeword?.ready,
    }));
  }, [backgroundWakeStatus, setupStatus.isReady, settings, wakePhrase, state, wakeStatus]);

  const clearFollowupDelay = useCallback(() => {
    if (followupDelayRef.current !== null) {
      window.clearTimeout(followupDelayRef.current);
      followupDelayRef.current = null;
    }
  }, []);

  const beginFollowupListening = () => {
    clearFollowupDelay();
    if (!conversation.shouldKeepListening() && !settings?.voice_presence?.followup_listening_enabled) {
      conversation.endSession("timeout");
      provider.resume?.();
      setState("wake_listening");
      return;
    }
    conversation.registerTurnStart("followup");
    conversation.updateState("followup_listening");
    setState("followup_listening");
    events.appendEvent("voice.conversation.followup_listening", "Listening again");
    events.appendEvent("voice.followup.listening.started", "Listening for follow-up...");
    commandCapture.startCapture();
  };

  const scheduleFollowupListening = useCallback(() => {
    clearFollowupDelay();
    const delay = Math.max(0, Math.min(5000, followupDelayMs));
    followupDelayRef.current = window.setTimeout(beginFollowupListening, delay);
  }, [beginFollowupListening, clearFollowupDelay, followupDelayMs]);

  const speech = useVoicePresenceSpeech({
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
          provider.resume?.();
          setState("wake_listening");
        }
      }
    },
    onSpeechInterrupted: () => {
      events.appendEvent("voice.speech.interrupted", "Stopped speaking");
    },
    onError: (err) => {
      console.warn("Speech error, continuing flow", err);
      if (stateRef.current === "speaking") {
        conversation.updateState("listening");
        setState("command_listening");
        events.appendEvent("voice.command.listening", "Go ahead...");
        commandCapture.startCapture();
      } else if (stateRef.current === "result_speaking") {
        conversation.endSession("error");
        provider.resume?.();
        setState("wake_listening");
      }
    }
  });

  const commandCapture = useWakeCommandCapture({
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
        provider.resume?.();
        setState("wake_listening");
      } else if (stateRef.current !== "transcribing" && stateRef.current !== "transcript_ready") {
        events.appendEvent("voice.sleeping", "Timed out");
        conversation.endSession("timeout");
        provider.resume?.();
        setState("wake_listening");
      }
    }
  });

  // Watch for audio capture completion
  useEffect(() => {
    if (commandCapture.audioBlob && (state === "endpoint_waiting" || state === "followup_endpoint_waiting")) {
      const isFollowUp = state === "followup_endpoint_waiting";
      conversation.updateState("transcribing");
      setState(isFollowUp ? "followup_transcribing" : "command_captured");
      events.appendEvent(isFollowUp ? "voice.followup.transcription.started" : "voice.transcription.started", "Transcribing...");
      
      // Speak acknowledgement if enabled
      if (settings?.voice_presence?.spoken_acknowledgements_enabled) {
        speech.speakShortPhrase("commandAcknowledgements").catch(console.error);
      }
    }
  }, [commandCapture.audioBlob, state, settings, events, speech]);

  const speakActionResult = useCallback(async (action: ZaynCommandAction) => {
    // Only speak if it was a voice-originated command
    const isVoice = action.executionSource?.startsWith("voice") || stateRef.current !== "off";
    if (!isVoice) return;

    provider.pause?.();
    setState("result_speaking");
    events.appendEvent("voice.result.speaking.started", "Answering...");
    
    // Store context for follow-up
    const nextResultContext: LastVoiceResultContext = {
      source: action.executionSource?.includes("wake") ? "wake_command" : "push_to_talk",
      lastActionId: action.id,
      lastPlanId: action.planId || undefined,
      lastResultStatus: action.status,
      lastResultTitle: action.label,
      lastResultSummary: action.resultSummary || undefined,
      selectedDocumentId: action.contextSnapshot.activeDocumentId,
      activeProjectId: action.contextSnapshot.activeProjectId,
      createdAt: new Date().toISOString(),
    };
    setLastResultContext(nextResultContext);
    conversation.registerActionResult(action, nextResultContext);

    await speech.speakActionResultSummary(action);
  }, [provider, events, speech, conversation]);

  const startWakeListening = useCallback(async () => {
    if (state === "wake_listening" || state === "ready") return;
    setState("ready");
    
    try {
      await provider.start({
        deviceId,
        phrase: wakePhrase,
        onStatus: (status) => {
          if (status === "listening") {
            setState("wake_listening");
            events.appendEvent("voice.wake.listening", `Waiting for "${wakePhrase}"`);
          }
          else if (status === "stopped") setState("off");
          else if (status === "error") {
            setState("error");
            events.markError("Wake provider error");
          }
          else if (status === "unavailable") setState("unavailable");
        },
        onDetected: () => {
          const now = Date.now();
          if (now - lastDetectionTimeRef.current < DETECTION_COOLDOWN_MS) {
            setDiagnostics(prev => ({ 
              ...prev, 
              lastIgnoredReason: "duplicate_cooldown", 
              duplicateSuppressionCount: prev.duplicateSuppressionCount + 1 
            }));
            return;
          }
          if (stateRef.current !== "wake_listening" && stateRef.current !== "off" && stateRef.current !== "ready") {
            let reason: WakeIgnoredReason = "conversation_active";
            if (stateRef.current === "speaking" || stateRef.current === "result_speaking") reason = "zayn_speaking";
            else if (stateRef.current === "command_listening" || stateRef.current === "speech_detected") reason = "command_capture_active";
            else if (stateRef.current === "transcript_ready" || stateRef.current === "followup_preview") reason = "transcript_preview_open";
            
            setDiagnostics(prev => ({ ...prev, lastIgnoredReason: reason }));
            return;
          }

          if (!settings?.voice_presence?.global_wake?.enabled && mode !== "in_app_wake") {
             setDiagnostics(prev => ({ ...prev, lastIgnoredReason: "global_wake_disabled" }));
             return;
          }

          lastDetectionTimeRef.current = now;
          setDiagnostics(prev => ({ 
            ...prev, 
            lastWakeAt: new Date().toISOString(), 
            focusAttemptCount: prev.focusAttemptCount + 1 
          }));

          // Clear any pending state
          clearFollowupDelay();
          commandCapture.cancelCapture();
          speech.stopSpeaking();

          const session = conversation.startSession(wakeProviderId === "manual_test" ? "manual_wake" : "wake");
          if (session?.mode === "conversation") {
            events.appendEvent("voice.conversation.started", "Conversation mode on");
          }
          setState("wake_detected");
          events.appendEvent("voice.wake.detected", "Heard you");

          if (options.onWakeDetected) {
            options.onWakeDetected();
          }
          
          // Pause wake engine
          provider.pause?.();
          
          // Greeting
          conversation.updateState("greeting");
          setState("greeting");
          events.appendEvent("voice.greeting.started", "Greeting...");
          
          if (settings?.voice_presence?.spoken_acknowledgements_enabled) {
            speech.speakShortPhrase("wakeGreetings").then((phrase) => {
              setLastGreeting(phrase);
              conversation.updateState("speaking");
              setState("speaking");
            }).catch(() => {
              // Fallback to text only if TTS fails
              setTimeout(() => {
                conversation.updateState("listening");
                setState("command_listening");
                commandCapture.startCapture();
              }, 1000);
            });
          } else {
            // Text only greeting transition
            setTimeout(() => {
              conversation.updateState("listening");
              setState("command_listening");
              commandCapture.startCapture();
            }, 800);
          }
        },
        onError: () => setState("error")
      });
    } catch (error) {
      console.error("Failed to start wake provider", error);
      setState("error");
    }
  }, [state, deviceId, wakePhrase, commandCapture, provider, events, speech, settings, conversation, wakeProviderId]);

  const stopWakeListening = useCallback(async () => {
    clearFollowupDelay();
    await provider.stop();
    commandCapture.cancelCapture();
    speech.stopSpeaking({ interrupted: true });
    setState("off");
    conversation.endSession("disabled");
    events.appendEvent("voice.sleeping", "Wake mode off");
  }, [clearFollowupDelay, commandCapture, provider, speech, events, conversation]);

  const resetToListening = useCallback(() => {
    clearFollowupDelay();
    commandCapture.cancelCapture();
    speech.stopSpeaking();
    provider.resume?.();
    setState("wake_listening");
    events.appendEvent("voice.wake.listening", `Waiting for "${wakePhrase}"`);
  }, [clearFollowupDelay, commandCapture, provider, speech, events, wakePhrase]);

  const pauseConversation = useCallback(() => {
    clearFollowupDelay();
    commandCapture.cancelCapture();
    provider.pause?.();
    conversation.pauseSession();
    setState("paused");
    events.appendEvent("voice.conversation.paused", "Conversation paused");
  }, [clearFollowupDelay, commandCapture, conversation, events, provider]);

  const resumeConversation = useCallback(() => {
    clearFollowupDelay();
    provider.pause?.();
    conversation.resumeSession();
    setState("followup_listening");
    events.appendEvent("voice.conversation.resumed", "Listening again");
    commandCapture.startCapture();
  }, [clearFollowupDelay, commandCapture, conversation, events, provider]);

  const endConversation = useCallback((reason: "user_said_stop" | "user_said_sleep" | "manual_close" | "timeout" = "manual_close") => {
    clearFollowupDelay();
    commandCapture.cancelCapture();
    suppressSpeechEndRef.current = true;
    speech.stopSpeaking({ interrupted: true });
    conversation.endSession(reason);
    provider.resume?.();
    setState("wake_listening");
    events.appendEvent("voice.conversation.ended", reason === "user_said_sleep" ? "Sleeping" : "Conversation ended", { level: "success" });
  }, [clearFollowupDelay, commandCapture, conversation, events, provider, speech]);

  const stopCurrentSpeech = useCallback(() => {
    clearFollowupDelay();
    suppressSpeechEndRef.current = true;
    speech.stopSpeaking({ interrupted: true });
    conversation.pauseSession();
    provider.pause?.();
    setState("paused");
    events.appendEvent("voice.speech.stopped", "Stopped speaking");
    events.appendEvent("voice.conversation.paused", "Conversation paused");
  }, [clearFollowupDelay, conversation, events, provider, speech]);

  // Lifecycle
  useEffect(() => {
    if (enabled && mode === "in_app_wake") {
      startWakeListening();
    } else {
      stopWakeListening();
    }
    return () => {
      stopWakeListening();
    };
  }, [enabled, mode, startWakeListening, stopWakeListening]);

  return useMemo(() => ({
    state,
    setState: (s: VoicePresenceState) => {
       if (s === "wake_listening") lastDetectionTimeRef.current = 0; // Clear cooldown on reset
       setState(s);
    },
    backgroundWakeStatus,
    diagnostics,
    setupStatus,
    isListening: state === "wake_listening",
    isUnavailable: !setupStatus.isReady && mode === "in_app_wake",
    lastGreeting,
    lastResultContext,
    audioBlob: commandCapture.audioBlob,
    mimeType: commandCapture.mimeType,
    events,
    speech,
    conversation,
    startWakeListening,
    stopWakeListening,
    resetToListening,
    pauseConversation,
    resumeConversation,
    endConversation,
    stopCurrentSpeech,
    speakActionResult,
    testWake: () => {
      if (provider.triggerWake) {
        provider.triggerWake();
      } else {
        console.warn("Current wake provider does not support manual triggering.");
      }
    }
  }), [
    state,
    backgroundWakeStatus,
    diagnostics,
    setupStatus,
    mode,
    lastGreeting,
    lastResultContext,
    commandCapture.audioBlob,
    commandCapture.mimeType,
    events,
    speech,
    conversation,
    startWakeListening,
    stopWakeListening,
    resetToListening,
    pauseConversation,
    resumeConversation,
    endConversation,
    stopCurrentSpeech,
    speakActionResult,
    provider,
  ]);
}
