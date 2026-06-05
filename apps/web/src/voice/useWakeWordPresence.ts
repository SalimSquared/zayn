import { useState, useEffect, useCallback } from "react";
import type { VoicePresenceState } from "./voicePresenceTypes";
import type { LocalSettings } from "../types";
import { voicePresencePhrases } from "./voicePresencePhrases";
import { manualWakeTestProvider } from "./manualWakeProvider";

export function useWakeWordPresence(settings: LocalSettings | null) {
  const [state, setState] = useState<VoicePresenceState>("off");
  const [lastGreeting, setLastGreeting] = useState<string | null>(null);
  
  const enabled = settings?.voice_presence?.enabled ?? false;
  const mode = settings?.voice_presence?.mode ?? "push_to_talk";
  const deviceId = settings?.voice_presence?.preferred_input_device_id;
  const wakePhrase = settings?.voice_presence?.wake_phrase || "Hey Zayn";

  const provider = manualWakeTestProvider; // Hardcoded to manual fallback for V-3 prototype
  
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
          setState("wake_detected");
          
          // Deterministic greeting
          const phrases = voicePresencePhrases.wakeGreetings;
          const greeting = phrases[Math.floor(Math.random() * phrases.length)];
          setLastGreeting(greeting);
          setState("greeting");
          
          // Simulate TTS playback time and feedback protection
          provider.pause?.();
          setTimeout(() => {
            setState("speaking");
            
            setTimeout(() => {
              // Finish greeting, resume listening
              provider.resume?.();
              setState("wake_listening");
            }, 1500); // Simulated speaking duration
          }, 200);
        },
        onError: () => setState("error")
      });
    } catch (error) {
      console.error("Failed to start wake provider", error);
      setState("error");
    }
  }, [state, deviceId, wakePhrase]);

  const stopWakeListening = useCallback(async () => {
    await provider.stop();
    setState("off");
  }, []);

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
    isListening: state === "wake_listening",
    isUnavailable: provider.kind === "manual_test", // Since V-3 is a prototype using manual
    lastGreeting,
    startWakeListening,
    stopWakeListening,
    testWake: provider.triggerWake.bind(provider)
  };
}
