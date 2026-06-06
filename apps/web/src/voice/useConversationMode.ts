import { useCallback, useMemo, useRef, useState } from "react";
import type { ZaynCommandAction } from "../assistant/actionTypes";
import type { LocalSettings } from "../types";
import type { LastVoiceResultContext } from "./voicePresenceTypes";
import type {
  ConversationContextSummary,
  ConversationControlCommand,
  ConversationExitCommand,
  ConversationExitReason,
  ConversationMode,
  ConversationSession,
  ConversationSessionState,
  ConversationTurnSource,
  StudySessionState,
} from "./conversationModeTypes";
import {
  buildConversationMemory,
  buildContextPackForRouting,
  resolveFollowUp,
} from "./conversationContextBuilder";

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const STOP_PATTERNS: Array<[RegExp, ConversationExitReason]> = [
  [/^(stop|stop listening|end conversation|that's all|that is all|we're done|we are done)$/i, "user_said_stop"],
  [/^(go to sleep|sleep|sleep now)$/i, "user_said_sleep"],
  [/^(never mind|nevermind|cancel)$/i, "user_said_stop"],
];

const PAUSE_PATTERNS = [
  /^wait$/i,
  /^hold on$/i,
  /^pause$/i,
  /^pause listening$/i,
  /^one second$/i,
  /^give me a second$/i,
];

const RESUME_PATTERNS = [
  /^continue$/i,
  /^go on$/i,
  /^resume$/i,
  /^keep going$/i,
  /^okay continue$/i,
  /^ok continue$/i,
];

const STOP_SPEAKING_PATTERNS = [
  /^stop talking$/i,
  /^stop speaking$/i,
  /^quiet$/i,
  /^enough$/i,
  /^pause speaking$/i,
];

const CANCEL_TURN_PATTERNS = [
  /^cancel$/i,
  /^never mind$/i,
  /^nevermind$/i,
  /^forget that$/i,
  /^ignore that$/i,
];

const LEADING_CONTROL_PATTERNS = [
  /^(wait|hold on|one second|give me a second),?\s+(.+)$/i,
  /^(pause),?\s+(.+)$/i,
];

function cleanCommand(input: string): string {
  return input.trim().replace(/[.!?]+$/g, "").replace(/\s+/g, " ");
}

function settingsMode(settings: LocalSettings | null): ConversationMode {
  const conversation = settings?.voice_presence?.conversation_mode;
  if (!conversation?.enabled) return "single_turn";
  return conversation.default_mode ?? "single_turn";
}

export function useConversationMode(settings: LocalSettings | null) {
  const [session, setSession] = useState<ConversationSession | null>(null);
  const conversationSettings = settings?.voice_presence?.conversation_mode;
  const maxTurns = Math.max(1, conversationSettings?.max_turns_per_session ?? 8);
  const mode = settingsMode(settings);
  const lastCommandRef = useRef("");

  const startSession = useCallback((source: ConversationTurnSource, contextSummary?: ConversationContextSummary) => {
    if (mode === "off") return null;
    const now = new Date().toISOString();
    const nextSession: ConversationSession = {
      id: makeId("conversation"),
      startedAt: now,
      updatedAt: now,
      mode,
      state: "starting",
      turns: [{
        id: makeId("turn"),
        source,
        createdAt: now,
      }],
      contextSummary,
    };
    setSession(nextSession);
    return nextSession;
  }, [mode]);

  const endSession = useCallback((reason: ConversationExitReason) => {
    setSession((current) => current ? {
      ...current,
      state: reason === "user_said_sleep" ? "sleeping" : "ended",
      exitReason: reason,
      updatedAt: new Date().toISOString(),
    } : current);
  }, []);

  const pauseSession = useCallback(() => {
    setSession((current) => current ? { ...current, state: "paused", updatedAt: new Date().toISOString() } : current);
  }, []);

  const resumeSession = useCallback(() => {
    setSession((current) => current ? { ...current, state: "listening", updatedAt: new Date().toISOString() } : current);
  }, []);

  const updateState = useCallback((state: ConversationSessionState) => {
    setSession((current) => current ? { ...current, state, updatedAt: new Date().toISOString() } : current);
  }, []);

  const registerTurnStart = useCallback((source: ConversationTurnSource, contextSummary?: ConversationContextSummary) => {
    const now = new Date().toISOString();
    setSession((current) => {
      if (!current || ["ended", "sleeping", "idle"].includes(current.state)) {
        return {
          id: makeId("conversation"),
          startedAt: now,
          updatedAt: now,
          mode,
          state: "listening",
          turns: [{ id: makeId("turn"), source, createdAt: now }],
          contextSummary,
        };
      }
      return {
        ...current,
        state: "listening",
        updatedAt: now,
        contextSummary: contextSummary ?? current.contextSummary,
        turns: [
          ...current.turns,
          { id: makeId("turn"), source, createdAt: now },
        ],
      };
    });
  }, [mode]);

  const updateLatestTurn = useCallback((patch: Partial<ConversationSession["turns"][number]>) => {
    setSession((current) => {
      if (!current || current.turns.length === 0) return current;
      const turns = [...current.turns];
      turns[turns.length - 1] = { ...turns[turns.length - 1], ...patch };
      return { ...current, turns, updatedAt: new Date().toISOString() };
    });
  }, []);

  const registerTranscript = useCallback((transcript: string) => {
    lastCommandRef.current = transcript;
    updateState("transcript_preview");
    updateLatestTurn({ transcript: transcript.slice(0, 500) });
  }, [updateLatestTurn, updateState]);

  const registerReviewedTranscript = useCallback((text: string) => {
    lastCommandRef.current = text;
    updateState("understanding");
    updateLatestTurn({ reviewedTranscript: text.slice(0, 500) });
  }, [updateLatestTurn, updateState]);

  const registerActionStart = useCallback((action: ZaynCommandAction) => {
    updateState("acting");
    updateLatestTurn({
      actionId: action.id,
      commandId: action.planId ?? action.id,
      safetyDecision: action.executionDecision ?? action.executionStatus ?? action.safetyClass,
    });
  }, [updateLatestTurn, updateState]);

  const registerActionResult = useCallback((action: ZaynCommandAction, resultContext?: LastVoiceResultContext | null) => {
    updateState("speaking");
    updateLatestTurn({
      actionId: action.id,
      commandId: action.planId ?? action.id,
      resultSummary: (action.resultSummary || action.errorMessage || action.label).slice(0, 500),
      safetyDecision: action.executionDecision ?? action.executionStatus ?? action.safetyClass,
    });
    setSession((current) => {
      if (!current) return null;
      const followUp = resolveFollowUp(lastCommandRef.current, current);
      return {
        ...current,
        lastResultContext: resultContext ?? current.lastResultContext,
        unresolvedFollowUpTarget: followUp.isFollowUp ? cleanCommand(lastCommandRef.current) : undefined,
        contextSummary: {
          ...current.contextSummary,
          activeDocumentTitle: action.contextSnapshot.activeDocumentTitle,
          activeDocumentId: action.contextSnapshot.activeDocumentId,
          activeProjectTitle: action.contextSnapshot.activeProjectTitle,
          activeProjectId: action.contextSnapshot.activeProjectId,
          selectedPassagePreview: action.contextSnapshot.selectedPassageText?.slice(0, 220),
          lastActionId: action.id,
          lastPlanId: action.planId ?? undefined,
          lastResultSummary: (action.resultSummary || action.label).slice(0, 220),
          lastSpokenSummary: (action.resultSummary || action.label).slice(0, 140),
          lastReadPassage: (action.id === "tts.speak_selected" || action.id === "reader.previous")
            ? (action.contextSnapshot.selectedPassageText || action.contextSnapshot.activeSegmentText)?.slice(0, 100)
            : current.contextSummary?.lastReadPassage,
          currentSegmentId: action.contextSnapshot.activeSegmentId,
          playbackState: action.contextSnapshot.playbackActive ? "playing" : "stopped",
        },
        updatedAt: new Date().toISOString(),
      };
    });
  }, [updateLatestTurn, updateState]);

  const updateStudySession = useCallback((studySession: StudySessionState | null) => {
    setSession((current) => {
       if (!current) return current;
       if (JSON.stringify(current.studySession) === JSON.stringify(studySession)) return current;
       return { ...current, studySession, updatedAt: new Date().toISOString() };
    });
  }, []);

  const detectExitCommand = useCallback((input: string): ConversationExitCommand => {
    const clean = cleanCommand(input);
    for (const [pattern, reason] of STOP_PATTERNS) {
      if (pattern.test(clean)) return { matched: true, reason, phrase: clean };
    }
    return { matched: false };
  }, []);

  const detectControlCommand = useCallback((input: string): ConversationControlCommand => {
    const clean = cleanCommand(input);
    if (!clean) return { matched: false, kind: "none" };

    for (const pattern of LEADING_CONTROL_PATTERNS) {
      const match = clean.match(pattern);
      const remainder = match?.[2]?.trim();
      if (remainder) {
        return {
          matched: true,
          kind: "content_after_control",
          phrase: match?.[1],
          remainder,
        };
      }
    }

    for (const [pattern, reason] of STOP_PATTERNS) {
      if (pattern.test(clean)) {
        return {
          matched: true,
          kind: reason === "user_said_sleep" ? "sleep" : "end_session",
          phrase: clean,
          exitReason: reason,
        };
      }
    }

    if (PAUSE_PATTERNS.some((pattern) => pattern.test(clean))) {
      return { matched: true, kind: "pause", phrase: clean };
    }
    if (RESUME_PATTERNS.some((pattern) => pattern.test(clean))) {
      return { matched: true, kind: "resume", phrase: clean };
    }
    if (STOP_SPEAKING_PATTERNS.some((pattern) => pattern.test(clean))) {
      return { matched: true, kind: "stop_speaking", phrase: clean };
    }
    if (CANCEL_TURN_PATTERNS.some((pattern) => pattern.test(clean))) {
      return { matched: true, kind: "cancel_turn", phrase: clean };
    }

    return { matched: false, kind: "none" };
  }, []);

  const shouldKeepListening = useCallback(() => {
    if (!session || session.state === "ended" || session.state === "sleeping" || session.state === "paused") return false;
    if (session.mode !== "conversation") return false;
    if (!conversationSettings?.keep_listening_after_result) return false;
    return session.turns.length < maxTurns;
  }, [conversationSettings?.keep_listening_after_result, maxTurns, session]);

  const buildConversationContextForNextTurn = useCallback(() => {
    if (!session) return null;
    return {
      sessionId: session.id,
      mode: session.mode,
      state: session.state,
      turnCount: session.turns.length,
      lastResultContext: session.lastResultContext ?? null,
      contextSummary: session.contextSummary ?? null,
      recentTurns: session.turns.slice(-3).map((turn) => ({
        source: turn.source,
        transcript: turn.reviewedTranscript ?? turn.transcript,
        actionId: turn.actionId,
        resultSummary: turn.resultSummary,
      })),
    };
  }, [session]);

  const summary = useMemo(() => {
    if (!session) return null;
    return {
      id: session.id,
      mode: session.mode,
      state: session.state,
      turnCount: session.turns.length,
      maxTurns,
      isActive: !["ended", "sleeping", "idle"].includes(session.state),
    };
  }, [maxTurns, session]);

  const buildMemory = useCallback(() => buildConversationMemory(session), [session]);
  const buildContextPack = useCallback(() => buildContextPackForRouting(session), [session]);

  return useMemo(() => ({
    session,
    summary,
    mode,
    maxTurns,
    startSession,
    endSession,
    pauseSession,
    resumeSession,
    updateState,
    registerTurnStart,
    registerTranscript,
    registerReviewedTranscript,
    registerActionStart,
    registerActionResult,
    updateStudySession,
    detectExitCommand,
    detectControlCommand,
    shouldKeepListening,
    buildConversationContextForNextTurn,
    buildConversationMemory: buildMemory,
    buildContextPackForRouting: buildContextPack,
  }), [
    session,
    summary,
    mode,
    maxTurns,
    startSession,
    endSession,
    pauseSession,
    resumeSession,
    updateState,
    registerTurnStart,
    registerTranscript,
    registerReviewedTranscript,
    registerActionStart,
    registerActionResult,
    updateStudySession,
    detectExitCommand,
    detectControlCommand,
    shouldKeepListening,
    buildConversationContextForNextTurn,
    buildMemory,
    buildContextPack,
  ]);
}
