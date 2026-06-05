import { useState, useEffect, useCallback, useRef } from "react";
import type { VoicePresenceState } from "./voicePresenceTypes";
import type { LocalSettings } from "../types";
import { voicePresencePhrases } from "./voicePresencePhrases";
import { manualWakeTestProvider } from "./manualWakeProvider";
import { useWakeCommandCapture } from "./useWakeCommandCapture";

export function useWakeWordPresence(settings: LocalSettings | null) {
  const [state, setState] = useState<VoicePresenceState>("off");
  const [lastGreeting, setLastGreeting] = useState<string | null>(null);
  
  const enabled = settings?.voice_presence?.enabled ?? false;
  const mode = settings?.voice_presence?.mode ?? "push_to_talk";
  const deviceId = settings?.voice_presence?.preferred_input_device_id;
  const wakePhrase = settings?.voice_presence?.wake_phrase || "Hey Zayn";

  const provider = manualWakeTestProvider; // Hardcoded to manual fallback for V-3 prototype
  
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);

  const commandCapture = useWakeCommandCapture({
    deviceId,
    onSpeechStarted: () => setState("speech_detected"),
    onEndpointed: () => setState("endpoint_waiting"),
    onTimeout: () => {
      if (stateRef.current !== "transcribing" && stateRef.current !== "transcript_ready") {
        provider.resume?.();
        setState("wake_listening");
      }
    }
  });

  // Watch for audio capture completion
  useEffect(() => {
    if (commandCapture.audioBlob && state === "endpoint_waiting") {
      setState("command_captured");
    }
  }, [commandCapture.audioBlob, state]);

  const startWakeListening = useCallback(async () => {
    if (state === "wake_listening" || state === "ready") return;
    setState("ready");
    
    try {
      await provider.start({
        deviceId,
        phrase: wakePhrase,
        onStatus: (status) => {
          if (status === "listening") setState("wake_listening");
          else if (status === "stopped") setState("off");
          else if (status === "error") setState("error");
          else if (status === "unavailable") setState("unavailable");
        },
        onDetected: () => {
          if (stateRef.current !== "wake_listening") return;
          setState("wake_detected");
          
          // Deterministic greeting
          const phrases = voicePresencePhrases.wakeGreetings;
          const greeting = phrases[Math.floor(Math.random() * phrases.length)];
          setLastGreeting(greeting);
          setState("greeting");
          
          // Pause wake engine
          provider.pause?.();
          
          setTimeout(() => {
            setState("speaking");
            
            setTimeout(() => {
              // Transition to command listening
              setState("command_listening");
              commandCapture.startCapture();
            }, 1200); 
          }, 200);
        },
        onError: () => setState("error")
      });
    } catch (error) {
      console.error("Failed to start wake provider", error);
      setState("error");
    }
  }, [state, deviceId, wakePhrase, commandCapture, provider]);

  const stopWakeListening = useCallback(async () => {
    await provider.stop();
    commandCapture.cancelCapture();
    setState("off");
  }, [commandCapture, provider]);

  const resetToListening = useCallback(() => {
    commandCapture.cancelCapture();
    provider.resume?.();
    setState("wake_listening");
  }, [commandCapture, provider]);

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
    setState, // Allow external override (e.g. for transcribing)
    isListening: state === "wake_listening",
    isUnavailable: provider.kind === "manual_test",
    lastGreeting,
    audioBlob: commandCapture.audioBlob,
    mimeType: commandCapture.mimeType,
    startWakeListening,
    stopWakeListening,
    resetToListening,
    testWake: provider.triggerWake.bind(provider)
  };
}

