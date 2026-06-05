import type { ActiveSurface } from "../assistant/actionTypes";
import type { LastVoiceResultContext } from "./voicePresenceTypes";
import type { StudySessionState } from "./studyModeTypes";
export type { StudySessionState };

export type ConversationMode = "off" | "single_turn" | "conversation";

export type ConversationSessionState =
  | "idle"
  | "starting"
  | "greeting"
  | "listening"
  | "speech_detected"
  | "endpointing"
  | "transcribing"
  | "transcript_preview"
  | "awaiting_user_send"
  | "understanding"
  | "acting"
  | "speaking"
  | "followup_listening"
  | "paused"
  | "sleeping"
  | "ended"
  | "error";

export type ConversationExitReason =
  | "user_said_stop"
  | "user_said_sleep"
  | "timeout"
  | "manual_close"
  | "provider_changed"
  | "error"
  | "disabled";

export type ConversationTurnSource =
  | "wake"
  | "manual_wake"
  | "push_to_talk"
  | "followup"
  | "typed";

export interface ConversationTurn {
  id: string;
  source: ConversationTurnSource;
  transcript?: string;
  reviewedTranscript?: string;
  commandId?: string;
  actionId?: string;
  resultSummary?: string;
  safetyDecision?: string;
  intent?: string;
  createdAt: string;
}

export interface ConversationContextSummary {
  activeSurface?: ActiveSurface;
  activeDocumentTitle?: string | null;
  activeDocumentId?: string | null;
  activeProjectTitle?: string | null;
  activeProjectId?: string | null;
  selectedPassagePreview?: string;
  lastResultSummary?: string;
  lastActionId?: string;
  lastPlanId?: string;
  lastSpokenSummary?: string;
  lastReadPassage?: string;
  currentSegmentId?: string | null;
  playbackState?: "playing" | "paused" | "stopped";
}

export interface ConversationSession {
  id: string;
  startedAt: string;
  updatedAt: string;
  mode: ConversationMode;
  state: ConversationSessionState;
  turns: ConversationTurn[];
  lastResultContext?: LastVoiceResultContext | null;
  contextSummary?: ConversationContextSummary;
  currentTopic?: string;
  unresolvedFollowUpTarget?: string;
  studySession?: StudySessionState | null;
  exitReason?: ConversationExitReason;
}

/** Lightweight session-local memory structure for CM-4 */
export interface ConversationMemory {
  currentTopic?: string;
  lastUserIntent?: string;
  lastAssistantResultSummary?: string;
  lastActionId?: string;
  lastSafetyDecision?: string;
  activeProjectId?: string | null;
  activeDocumentId?: string | null;
  lastReadPassage?: string;
  unresolvedFollowUpTarget?: string; // e.g. "that", "it"
  studySession?: StudySessionState | null;
  turnHistory: Array<{
    user: string;
    assistant: string;
  }>;
}

export interface ConversationExitCommand {
  matched: boolean;
  reason?: ConversationExitReason;
  phrase?: string;
}

export type ConversationControlKind =
  | "none"
  | "end_session"
  | "sleep"
  | "pause"
  | "resume"
  | "stop_speaking"
  | "cancel_turn"
  | "content_after_control";

export interface ConversationControlCommand {
  matched: boolean;
  kind: ConversationControlKind;
  phrase?: string;
  remainder?: string;
  exitReason?: ConversationExitReason;
}
