import { useState, useCallback, useMemo } from "react";
import type { VoiceActionEvent, VoiceActionEventType } from "./voicePresenceTypes";

const MAX_EVENTS = 20;

export function useVoiceActionEvents() {
  const [events, setEvents] = useState<VoiceActionEvent[]>([]);

  const appendEvent = useCallback((
    type: VoiceActionEventType,
    label: string,
    options?: {
      detail?: string;
      level?: VoiceActionEvent["level"];
      source?: VoiceActionEvent["source"];
      planId?: string;
      actionId?: string;
    }
  ) => {
    const newEvent: VoiceActionEvent = {
      id: `ev_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      type,
      label,
      detail: options?.detail,
      level: options?.level || "info",
      at: new Date().toISOString(),
      source: options?.source,
      planId: options?.planId,
      actionId: options?.actionId,
    };

    setEvents((current) => {
      // Avoid duplicate spam if it's the same type and label in a short window
      const last = current[0];
      if (last && last.type === type && last.label === label) {
        // Just update timestamp? For now just return to avoid spam
        return current;
      }
      return [newEvent, ...current].slice(0, MAX_EVENTS);
    });
  }, []);

  const clearEvents = useCallback(() => {
    setEvents([]);
  }, []);

  const latestEvent = events[0] || null;

  return useMemo(() => ({
    events,
    latestEvent,
    appendEvent,
    clearEvents,
    
    // Helpers
    markListening: () => appendEvent("voice.command.listening", "Listening..."),
    markTranscribing: () => appendEvent("voice.transcription.started", "Transcribing..."),
    markUnderstanding: () => appendEvent("voice.intent.understanding", "Understanding..."),
    markPlanning: () => appendEvent("voice.action.planning", "Planning action..."),
    markResearchResolving: () => appendEvent("voice.research.context_resolving", "Finding project..."),
    markResearchSources: () => appendEvent("voice.research.sources_loading", "Reading sources..."),
    markResearchPreviewReady: () => appendEvent("voice.research.preview_ready", "Preview ready", { level: "success" }),
    markAwaitingConfirmation: () => appendEvent("voice.confirmation.required", "Needs confirmation", { level: "warning" }),
    markDone: (detail?: string) => appendEvent("voice.action.succeeded", "Done", { detail, level: "success" }),
    markError: (message: string) => appendEvent("voice.error", "Error", { detail: message, level: "error" }),
  }), [events, latestEvent, appendEvent, clearEvents]);
}
