import { useState, useCallback, useRef } from "react";
import { runTtsBenchmark } from "../api/client";
import { voicePresencePhrases } from "./voicePresencePhrases";
import type { ZaynCommandAction } from "../assistant/actionTypes";

export type PhraseCategory = keyof typeof voicePresencePhrases;

export interface VoicePresenceSpeechOptions {
  onSpeechStart?: (text: string) => void;
  onSpeechEnd?: () => void;
  onError?: (error: Error) => void;
}

export function useVoicePresenceSpeech(options?: VoicePresenceSpeechOptions) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (isSpeaking) {
      setIsSpeaking(false);
      options?.onSpeechEnd?.();
    }
  }, [isSpeaking, options]);

  const speakText = useCallback(async (text: string) => {
    stopSpeaking();
    setIsSpeaking(true);
    options?.onSpeechStart?.(text);

    try {
      // Use benchmark route for arbitrary short phrases
      const res = await runTtsBenchmark({ text });
      
      if (res.status === "ok" && res.audio_url) {
        const audio = new Audio(res.audio_url);
        audioRef.current = audio;
        
        audio.onended = () => {
          setIsSpeaking(false);
          options?.onSpeechEnd?.();
          audioRef.current = null;
        };

        audio.onerror = (e) => {
          console.error("Audio playback error", e);
          setIsSpeaking(false);
          options?.onError?.(new Error("Audio playback failed"));
          audioRef.current = null;
        };

        await audio.play();
      } else {
        throw new Error("Failed to generate TTS audio");
      }
    } catch (err) {
      console.error("TTS error", err);
      setIsSpeaking(false);
      options?.onError?.(err instanceof Error ? err : new Error(String(err)));
      // Fallback: just wait a bit to simulate speaking time if it fails?
      // Or just return. Text fallback is handled by UI showing the status.
    }
  }, [options, stopSpeaking]);

  const speakShortPhrase = useCallback(async (category: PhraseCategory) => {
    const phrases = voicePresencePhrases[category];
    const phrase = phrases[Math.floor(Math.random() * phrases.length)];
    await speakText(phrase);
    return phrase;
  }, [speakText]);

  const speakActionResultSummary = useCallback(async (action: ZaynCommandAction) => {
    let phrase = "";

    if (action.status === "completed" || action.executionStatus === "succeeded") {
      if (action.id.startsWith("task.")) {
        phrase = "Done. I updated your tasks.";
      } else if (action.id.startsWith("nav.") || action.id.startsWith("settings.")) {
        phrase = "Done.";
      } else if (action.id === "document.summarize_current") {
        phrase = "Done. I summarized the document.";
      } else if (action.id === "document.explain_selection") {
        phrase = "I found an explanation for you.";
      } else {
        phrase = "Done.";
      }
    } else if (action.status === "needs_confirmation" || action.executionStatus === "awaiting_confirmation") {
      phrase = "I need your confirmation first.";
    } else if (action.executionStatus === "blocked" || action.executionStatus === "future") {
      phrase = "I can't do that yet.";
    } else if (action.status === "failed" || action.executionStatus === "failed") {
      phrase = "Something went wrong.";
    } else if (action.executionStatus === "cancelled") {
      phrase = "Cancelled.";
    }

    if (phrase) {
      await speakText(phrase);
    }
    return phrase;
  }, [speakText]);

  return {
    isSpeaking,
    speakText,
    speakShortPhrase,
    speakActionResultSummary,
    stopSpeaking,
  };
}
