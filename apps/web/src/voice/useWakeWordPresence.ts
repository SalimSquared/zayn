import { useState, useEffect, useCallback, useRef } from "react";
import type { VoicePresenceState } from "./voicePresenceTypes";
import type { LocalSettings } from "../types";
import { manualWakeTestProvider } from "./manualWakeProvider";
import { useWakeCommandCapture } from "./useWakeCommandCapture";
import { useVoiceActionEvents } from "./useVoiceActionEvents";
import { useVoicePresenceSpeech } from "./useVoicePresenceSpeech";

export function useWakeWordPresence(settings: LocalSettings | null) {
  const [state, setState] = useState<VoicePresenceState>("off");
  const [lastGreeting, setLastGreeting] = useState<string | null>(null);
  
  const enabled = settings?.voice_presence?.enabled ?? false;
  const mode = settings?.voice_presence?.mode ?? "push_to_talk";
  const deviceId = settings?.voice_presence?.preferred_input_device_id;
  const wakePhrase = settings?.voice_presence?.wake_phrase || "Hey Zayn";

  const provider = manualWakeTestProvider; // Hardcoded to manual fallback for V-3 prototype
  
  const events = useVoiceActionEvents();
  
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);

  const speech = useVoicePresenceSpeech({
    onSpeechEnd: () => {
      if (stateRef.current === "speaking") {
        setState("command_listening");
        events.appendEvent("voice.command.listening", "Go ahead...");
        commandCapture.startCapture();
      }
    },
    onError: (err) => {
      console.warn("Speech error, continuing flow", err);
      if (stateRef.current === "speaking") {
        setState("command_listening");
        events.appendEvent("voice.command.listening", "Go ahead...");
        commandCapture.startCapture();
      }
    }
  });

  const commandCapture = useWakeCommandCapture({
    deviceId,
    onSpeechStarted: () => {
      setState("speech_detected");
      events.appendEvent("voice.speech.started", "Listening...");
    },
    onEndpointed: () => {
      setState("endpoint_waiting");
      events.appendEvent("voice.speech.ended", "Finishing...");
    },
    onTimeout: () => {
      if (stateRef.current !== "transcribing" && stateRef.current !== "transcript_ready") {
        events.appendEvent("voice.sleeping", "Timed out");
        provider.resume?.();
        setState("wake_listening");
      }
    }
  });

  // Watch for audio capture completion
  useEffect(() => {
    if (commandCapture.audioBlob && state === "endpoint_waiting") {
      setState("command_captured");
      events.appendEvent("voice.transcription.started", "Transcribing...");
      
      // Speak acknowledgement if enabled
      if (settings?.voice_presence?.spoken_acknowledgements_enabled) {
        speech.speakShortPhrase("commandAcknowledgements").catch(console.error);
      }
    }
  }, [commandCapture.audioBlob, state, settings, events, speech]);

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
    isListening: state === "wake_listening",
    isUnavailable: provider.kind === "manual_test",
    lastGreeting,
    audioBlob: commandCapture.audioBlob,
    mimeType: commandCapture.mimeType,
    events,
    speech,
    startWakeListening,
    stopWakeListening,
    resetToListening,
    testWake: provider.triggerWake.bind(provider)
  };
}


