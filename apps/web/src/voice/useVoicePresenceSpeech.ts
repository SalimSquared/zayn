import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { runTtsBenchmark } from "../api/client";
import { voicePresencePhrases } from "./voicePresencePhrases";
import type { LocalSettings } from "../types";
import type { ZaynCommandAction } from "../assistant/actionTypes";

export type PhraseCategory = keyof typeof voicePresencePhrases;

export interface VoicePresenceSpeechOptions {
  onSpeechStart?: (text: string) => void;
  onSpeechEnd?: () => void;
  onSpeechInterrupted?: () => void;
  onError?: (error: Error) => void;
  settings?: LocalSettings | null;
}

export function useVoicePresenceSpeech(options?: VoicePresenceSpeechOptions) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const settings = options?.settings;

  const providerStatus = useMemo(() => {
    if (!settings) return { isReady: false, reason: "No settings loaded" };
    const { provider } = settings.tts;
    if (provider === "none") return { isReady: false, reason: "Speech disabled" };
    
    if (provider === "azure_speech") {
      const isReady = Boolean(settings.tts.azure_speech.api_key_configured || settings.tts.azure_speech.api_key);
      return { isReady, reason: isReady ? "Azure Ready" : "Azure API key missing" };
    }
    
    if (provider === "cartesia") {
      const isReady = Boolean(settings.tts.cartesia?.api_key_configured || settings.tts.cartesia?.api_key);
      const hasVoice = Boolean(settings.tts.cartesia?.voice_id);
      if (!isReady) return { isReady: false, reason: "Cartesia API key missing" };
      if (!hasVoice) return { isReady: false, reason: "Cartesia Voice ID missing" };
      return { isReady: true, reason: "Cartesia Ready" };
    }
    
    return { isReady: true, reason: `${provider} Ready` };
  }, [settings]);

  const isProviderReady = providerStatus.isReady;

  const isEnabled = useMemo(() => {
    return settings?.voice_presence?.spoken_feedback_enabled !== false;
  }, [settings?.voice_presence?.spoken_feedback_enabled]);

  const stopSpeaking = useCallback((optionsForStop?: { interrupted?: boolean }) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (isSpeaking) {
      setIsSpeaking(false);
      if (optionsForStop?.interrupted) {
        options?.onSpeechInterrupted?.();
      } else {
        options?.onSpeechEnd?.();
      }
    }
  }, [isSpeaking, options]);

  const isProcessingRef = useRef(false);

  const speakText = useCallback(async (text: string, optionsForSpeak?: { timeoutMs?: number }) => {
    if (isProcessingRef.current) {
       console.warn("Speech already in progress, skipping", text);
       return;
    }
    
    stopSpeaking();
    setIsSpeaking(true);
    isProcessingRef.current = true;
    options?.onSpeechStart?.(text);

    const timeoutMs = optionsForSpeak?.timeoutMs ?? 15000;
    const abortController = new AbortController();
    const timeoutId = window.setTimeout(() => abortController.abort(), timeoutMs);

    try {
      // Use benchmark route for arbitrary short phrases
      const res = await runTtsBenchmark({ 
        text,
        provider: settings?.tts.provider
      });
      
      if (res.status === "ok" && res.audio_url) {
        const audio = new Audio(res.audio_url);
        audioRef.current = audio;
        
        audio.onended = () => {
          setIsSpeaking(false);
          isProcessingRef.current = false;
          options?.onSpeechEnd?.();
          audioRef.current = null;
        };

        audio.onerror = (e) => {
          const errorMsg = (e instanceof Error) ? e.message : "Unknown playback error";
          console.error("Audio playback error", e);
          setIsSpeaking(false);
          isProcessingRef.current = false;
          const contentType = res.audio_url?.includes(".mp3") ? "audio/mpeg" : "audio/wav";
          options?.onError?.(new Error(`Audio playback failed (${contentType}). ${errorMsg}`));
          audioRef.current = null;
        };

        try {
          // Play with a short race to avoid hanging on blocked play promises
          await Promise.race([
            audio.play(),
            new Promise((_, reject) => 
              window.setTimeout(() => reject(new Error("Audio playback start timed out")), 5000)
            )
          ]);
        } catch (playErr) {
           console.error("Audio.play() failed or timed out", playErr);
           setIsSpeaking(false);
           isProcessingRef.current = false;
           const msg = (playErr instanceof Error) ? playErr.message : String(playErr);
           const contentType = res.audio_url?.includes(".mp3") ? "audio/mpeg" : "audio/wav";
           options?.onError?.(new Error(`Playback failed: ${msg} (${contentType})`));
           audioRef.current = null;
        }
      } else {
        throw new Error("Failed to generate TTS audio");
      }
    } catch (err) {
      console.error("TTS error", err);
      setIsSpeaking(false);
      isProcessingRef.current = false;
      options?.onError?.(err instanceof Error ? err : new Error(String(err)));
    } finally {
      window.clearTimeout(timeoutId);
    }
  }, [options, stopSpeaking]);

  const speakShortPhrase = useCallback(async (category: PhraseCategory) => {
    const phrases = voicePresencePhrases[category];
    const phrase = phrases[Math.floor(Math.random() * phrases.length)];
    await speakText(phrase);
    return phrase;
  }, [speakText]);

  const speakActionResultSummary = useCallback(async (action: ZaynCommandAction) => {
    let phrase = action.speakText || "";

    if (!phrase && (action.status === "completed" || action.executionStatus === "succeeded")) {
      if (action.id.startsWith("task.")) {
        phrase = "Done. I updated your tasks.";
      } else if (action.id === "assistant.answer_general") {
        phrase = action.resultSummary === "Zayn is ready." ? "I'm here." : "I've found an answer for you.";
      } else if (action.id === "nav.home") {
        phrase = "Opening your Home command center.";
      } else if (action.id === "nav.reader") {
        phrase = "Opening Reader.";
      } else if (action.id === "nav.projects") {
        phrase = "Opening your Research Projects.";
      } else if (action.id === "nav.notes") {
        phrase = "Opening your Notes and Note Previews.";
      } else if (action.id === "nav.tasks") {
        phrase = "Showing tasks.";
      } else if (action.id.startsWith("nav.") || action.id.startsWith("settings.")) {
        phrase = action.id.startsWith("settings.") ? "Opening settings." : "Done.";
      } else if (action.id === "reader.pause") {
        phrase = "Paused.";
      } else if (action.id === "reader.resume") {
        phrase = "Resuming.";
      } else if (action.id === "reader.next") {
        phrase = "Continuing to the next part.";
      } else if (action.id === "reader.previous") {
        phrase = "Repeating that part.";
      } else if (action.id === "voice.pause_wake") {
        phrase = "Wake detection paused.";
      } else if (action.id === "voice.resume_wake") {
        phrase = "Wake detection resumed.";
      } else if (action.id === "voice.sleep") {
        phrase = "Going to sleep.";
      } else if (action.id === "voice.show_diagnostics") {
        phrase = "Showing your voice diagnostics.";
      } else if (action.id === "companion.open") {
        phrase = "Companion is open.";
      } else if (action.id === "companion.hide") {
        phrase = "Companion is hidden.";
      } else if (action.id === "companion.expand") {
        phrase = "Sidebar expanded.";
      } else if (action.id === "companion.collapse") {
        phrase = "Sidebar collapsed.";
      } else if (action.id === "companion.clear_conversation" || action.id === "companion.new_conversation") {
        phrase = "Conversation cleared.";
      } else if (action.id === "notes.create_preview" || action.id === "obsidian.create_note_preview") {
        phrase = "I prepared a preview. I need your confirmation before saving.";
      } else if (action.id === "obsidian.append_working_memory_preview") {
        phrase = "I've added that to your working memory preview.";
      } else if (action.id === "task.create_proposal") {
        phrase = "I prepared a task preview. I need your confirmation before saving.";
      } else if (action.id === "study.quiz_me") {
        phrase = "Starting your quiz. I'll ask one question at a time.";
      } else if (action.id === "study.give_hint") {
        phrase = "Here is a hint.";
      } else if (action.id === "study.next_question") {
        phrase = "Next question.";
      } else if (action.id === "study.stop_quiz") {
        phrase = "Quiz ended.";
      } else if (action.id === "document.summarize_current") {
        phrase = "Done. I summarized the document.";
      } else if (action.id === "document.explain_selection") {
        phrase = "I found an explanation for you.";
      } else if (action.id === "daily.morning_briefing") {
        phrase = "Here is your local briefing.";
      } else if (action.id === "daily.plan_day") {
        phrase = "I've created a suggested plan for your day.";
      } else if (action.id === "daily.next_action") {
        phrase = "Based on your tasks, here's what I recommend next.";
      } else if (action.id === "daily.review_tasks") {
        phrase = "Opening your local tasks for review.";
      } else if (action.id === "daily.focus_session_preview") {
        phrase = "I've prepared a focus plan for you.";
      } else if (action.id === "daily.end_of_day_review") {
        phrase = "Let's review what you accomplished today.";
      } else if (action.id === "daily.convert_plan_to_tasks") {
        phrase = "I've drafted tasks from your plan. Review them in the Tasks surface.";
      } else if (action.id === "project.summarize_active_source") {
        phrase = "I summarized the active source for you.";
      } else if (action.id === "project.answer_active_question") {
        phrase = "I analyzed your sources and found an answer to your question.";
      } else if (action.id === "project.show_active_question") {
        phrase = "Here is the active question for this project.";
      } else if (action.id === "project.show_evidence") {
        phrase = "I've found some evidence snippets for you.";
      } else if (action.id === "project.save_synthesis_preview") {
        phrase = "I've prepared a synthesis preview.";
      } else if (action.id === "project.save_to_working_memory_preview") {
        phrase = "I've drafted a working memory update.";
      } else if (action.id === "project.create_memory_proposal") {
        phrase = "Opened project memory proposals.";
      } else if (action.id === "project.summarize_state") {
        phrase = "I summarized the project. Check the card.";
      } else if (action.id === "project.trace_term") {
        phrase = "I found the local mentions. Check the snippets.";
      } else if (action.id === "project.find_relevant_sources") {
        phrase = "I found the most relevant local sources.";
      } else if (action.id === "project.compare_sources") {
        phrase = "I compared the sources and found key differences.";
      } else if (action.id === "project.find_tensions") {
        phrase = "I found a few tensions worth reviewing.";
      } else if (action.id === "project.create_synthesis_preview") {
        phrase = "I prepared a synthesis preview.";
      } else {
        phrase = "Done.";
      }
    } else if (action.status === "needs_confirmation" || action.executionStatus === "awaiting_confirmation") {
      phrase = "I need your confirmation first.";
    } else if (action.executionStatus === "blocked" || action.executionStatus === "future") {
      if (action.id.includes("mail") || action.id.includes("email")) {
        phrase = "That integration is not connected yet.";
      } else if (action.id.includes("calendar")) {
        phrase = "Calendar is not connected yet.";
      } else if (action.id.includes("browser") || action.id.includes("youtube")) {
        phrase = "That external integration is not connected yet.";
      } else {
        phrase = "I can't do that yet.";
      }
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

  const speakActionResult = useCallback(async (action: ZaynCommandAction) => {
    if (!isEnabled) {
       console.log("[Zayn Speech] Skipped: spoken feedback disabled.");
       return null;
    }
    if (!isProviderReady) {
       console.warn("[Zayn Speech] Skipped: speech provider not ready.");
       return null;
    }
    
    return await speakActionResultSummary(action);
  }, [isEnabled, isProviderReady, speakActionResultSummary]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
        audioRef.current = null;
      }
    };
  }, []);

  return useMemo(() => ({
    isSpeaking,
    isProviderReady,
    providerStatus,
    isEnabled,
    speakText,
    speakShortPhrase,
    speakActionResultSummary,
    speakActionResult,
    stopSpeaking,
  }), [isSpeaking, isProviderReady, providerStatus, isEnabled, speakText, speakShortPhrase, speakActionResultSummary, speakActionResult, stopSpeaking]);
}
