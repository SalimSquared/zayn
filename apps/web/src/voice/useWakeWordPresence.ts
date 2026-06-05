import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import type { VoicePresenceState, LastVoiceResultContext } from "./voicePresenceTypes";
import type { LocalSettings, WakeStatusResponse } from "../types";
import { createWakeProvider } from "./wakeProviderFactory";
import { useWakeCommandCapture } from "./useWakeCommandCapture";
import { useVoiceActionEvents } from "./useVoiceActionEvents";
import { useVoicePresenceSpeech } from "./useVoicePresenceSpeech";
import { getVoiceSetupStatus } from "./voiceSetupStatus";
import type { ZaynCommandAction } from "../assistant/actionTypes";

export function useWakeWordPresence(
  settings: LocalSettings | null,
  wakeStatus: WakeStatusResponse | null = null
) {
  const [state, setState] = useState<VoicePresenceState>("off");
  const [lastGreeting, setLastGreeting] = useState<string | null>(null);
  const [lastResultContext, setLastResultContext] = useState<LastVoiceResultContext | null>(null);

  const enabled = settings?.voice_presence?.enabled ?? false;
  const mode = settings?.voice_presence?.mode ?? "push_to_talk";
  const deviceId = settings?.voice_presence?.preferred_input_device_id;
  const wakePhrase = settings?.voice_presence?.wake_phrase || "Hey Zayn";
  const wakeProviderId = settings?.voice_presence?.wake_provider || "manual_test";

  const setupStatus = useMemo(() => getVoiceSetupStatus(settings, wakeStatus), [settings, wakeStatus]);

  const provider = useMemo(() => createWakeProvider({
    providerId: wakeProviderId,
    settings,
    deviceId,
    wakePhrase,
  }), [wakeProviderId, settings, deviceId, wakePhrase]);

  const events = useVoiceActionEvents();
  
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);

  const speech = useVoicePresenceSpeech({
    onSpeechEnd: () => {
      if (stateRef.current === "speaking") {
        setState("command_listening");
        events.appendEvent("voice.command.listening", "Go ahead...");
        commandCapture.startCapture();
      } else if (stateRef.current === "result_speaking") {
        if (settings?.voice_presence?.followup_listening_enabled) {
          setState("followup_listening");
          events.appendEvent("voice.followup.listening.started", "Listening for follow-up...");
          commandCapture.startCapture();
        } else {
          provider.resume?.();
          setState("wake_listening");
        }
      }
    },
    onError: (err) => {
      console.warn("Speech error, continuing flow", err);
      if (stateRef.current === "speaking") {
        setState("command_listening");
        events.appendEvent("voice.command.listening", "Go ahead...");
        commandCapture.startCapture();
      } else if (stateRef.current === "result_speaking") {
        provider.resume?.();
        setState("wake_listening");
      }
    }
  });

  const commandCapture = useWakeCommandCapture({
    deviceId,
    onSpeechStarted: () => {
      if (stateRef.current === "followup_listening") {
        setState("followup_speech_detected");
        events.appendEvent("voice.followup.speech.started", "Listening...");
      } else {
        setState("speech_detected");
        events.appendEvent("voice.speech.started", "Listening...");
      }
    },
    onEndpointed: () => {
      if (stateRef.current === "followup_listening" || stateRef.current === "followup_speech_detected") {
        setState("followup_endpoint_waiting");
        events.appendEvent("voice.followup.speech.ended", "Finishing...");
      } else {
        setState("endpoint_waiting");
        events.appendEvent("voice.speech.ended", "Finishing...");
      }
    },
    onTimeout: () => {
      if (stateRef.current === "followup_listening" || stateRef.current === "followup_speech_detected") {
        events.appendEvent("voice.followup.timeout", "No follow-up heard");
        provider.resume?.();
        setState("wake_listening");
      } else if (stateRef.current !== "transcribing" && stateRef.current !== "transcript_ready") {
        events.appendEvent("voice.sleeping", "Timed out");
        provider.resume?.();
        setState("wake_listening");
      }
    }
  });

  // Watch for audio capture completion
  useEffect(() => {
    if (commandCapture.audioBlob && (state === "endpoint_waiting" || state === "followup_endpoint_waiting")) {
      const isFollowUp = state === "followup_endpoint_waiting";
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
    setLastResultContext({
      source: action.executionSource?.includes("wake") ? "wake_command" : "push_to_talk",
      lastActionId: action.id,
      lastPlanId: action.planId || undefined,
      lastResultStatus: action.status,
      lastResultTitle: action.label,
      lastResultSummary: action.resultSummary || undefined,
      selectedDocumentId: action.contextSnapshot.activeDocumentId,
      activeProjectId: action.contextSnapshot.activeProjectId,
      createdAt: new Date().toISOString(),
    });

    await speech.speakActionResultSummary(action);
  }, [provider, events, speech]);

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
          if (stateRef.current !== "wake_listening") return;
          setState("wake_detected");
          events.appendEvent("voice.wake.detected", "Heard you");
          
          // Pause wake engine
          provider.pause?.();
          
          // Greeting
          setState("greeting");
          events.appendEvent("voice.greeting.started", "Greeting...");
          
          if (settings?.voice_presence?.spoken_acknowledgements_enabled) {
            speech.speakShortPhrase("wakeGreetings").then((phrase) => {
              setLastGreeting(phrase);
              setState("speaking");
            }).catch(() => {
              // Fallback to text only if TTS fails
              setTimeout(() => {
                setState("command_listening");
                commandCapture.startCapture();
              }, 1000);
            });
          } else {
            // Text only greeting transition
            setTimeout(() => {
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
  }, [state, deviceId, wakePhrase, commandCapture, provider, events, speech, settings]);

  const stopWakeListening = useCallback(async () => {
    await provider.stop();
    commandCapture.cancelCapture();
    speech.stopSpeaking();
    setState("off");
    events.appendEvent("voice.sleeping", "Wake mode off");
  }, [commandCapture, provider, speech, events]);

  const resetToListening = useCallback(() => {
    commandCapture.cancelCapture();
    speech.stopSpeaking();
    provider.resume?.();
    setState("wake_listening");
    events.appendEvent("voice.wake.listening", `Waiting for "${wakePhrase}"`);
  }, [commandCapture, provider, speech, events, wakePhrase]);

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

  return {
    state,
    setState, // Allow external override
    setupStatus,
    isListening: state === "wake_listening",
    isUnavailable: !setupStatus.isReady && mode === "in_app_wake",
    lastGreeting,
    lastResultContext,
    audioBlob: commandCapture.audioBlob,
    mimeType: commandCapture.mimeType,
    events,
    speech,
    startWakeListening,
    stopWakeListening,
    resetToListening,
    speakActionResult,
    testWake: () => {
      if (provider.triggerWake) {
        provider.triggerWake();
      } else {
        console.warn("Current wake provider does not support manual triggering.");
      }
    }
  };
}
