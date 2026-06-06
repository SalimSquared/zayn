import type { ConversationSession, ConversationMemory } from "./conversationModeTypes";

export function buildConversationMemory(session: ConversationSession | null): ConversationMemory | null {
  if (!session) return null;

  const turns = session.turns.filter(t => t.transcript || t.reviewedTranscript);
  const lastTurn = turns[turns.length - 1];
  
  return {
    currentTopic: session.currentTopic,
    lastUserIntent: lastTurn?.intent,
    lastAssistantResultSummary: session.contextSummary?.lastResultSummary,
    lastActionId: session.contextSummary?.lastActionId,
    lastSafetyDecision: session.turns.slice(-1)[0]?.safetyDecision,
    activeProjectId: session.contextSummary?.activeProjectId,
    activeDocumentId: session.contextSummary?.activeDocumentId,
    lastReadPassage: session.contextSummary?.lastReadPassage,
    unresolvedFollowUpTarget: session.unresolvedFollowUpTarget,
    studySession: session.studySession,
    turnHistory: turns.slice(-5).map(t => ({
      user: t.reviewedTranscript || t.transcript || "",
      assistant: t.resultSummary || ""
    }))
  };
}

export function buildContextPackForRouting(session: ConversationSession | null): Record<string, any> {
  if (!session) return {};
  const memory = buildConversationMemory(session);
  if (!memory) return {};

  return {
    conversationMode: true,
    sessionId: session.id,
    currentTopic: memory.currentTopic,
    lastActionId: memory.lastActionId,
    lastResultSummary: memory.lastAssistantResultSummary,
    unresolvedFollowUpTarget: memory.unresolvedFollowUpTarget,
    turnHistory: memory.turnHistory,
    activeProjectId: memory.activeProjectId,
    activeDocumentId: memory.activeDocumentId
  };
}

/**
 * Conservative follow-up resolution.
 * Detects if a command is a follow-up and returns inferred intent/context.
 */
export function resolveFollowUp(command: string, session: ConversationSession | null): { 
  isFollowUp: boolean;
  inferredIntent?: string;
  targetId?: string;
} {
  const clean = command.toLowerCase().trim();
  if (!session || !clean) return { isFollowUp: false };

  // Patterns for follow-ups
  if (/^(explain (that|this|more)|more details|elaborate|tell me more|what do you mean|what does (this|that|the author) mean)$/i.test(clean)) {
    return { 
      isFollowUp: true, 
      inferredIntent: "explain_more",
      targetId: session.contextSummary?.lastActionId
    };
  }

  if (/^(continue|keep going|next|read the next part)$/i.test(clean)) {
    return { isFollowUp: true, inferredIntent: "continue" };
  }

  if (/^(pause|stop reading|pause reading|hold on)$/i.test(clean)) {
    return { isFollowUp: true, inferredIntent: "pause_reading" };
  }

  if (/^(resume|resume reading|start reading again)$/i.test(clean)) {
    return { isFollowUp: true, inferredIntent: "resume_reading" };
  }

  if (/^(repeat (that|this)|read (that|this) again|go back)$/i.test(clean)) {
    return { isFollowUp: true, inferredIntent: "repeat" };
  }

  if (/^(save that|save it|save to obsidian|make it a note)$/i.test(clean)) {
    return { isFollowUp: true, inferredIntent: "save_result" };
  }

  if (/^(read it aloud|read that|speak it|speak that|read this)$/i.test(clean)) {
    return { isFollowUp: true, inferredIntent: "read_aloud" };
  }

  if (/^(make that a task|add as a task)$/i.test(clean)) {
    return { isFollowUp: true, inferredIntent: "make_task" };
  }

  if (/^(try again|retry|redo)$/i.test(clean)) {
    return { isFollowUp: true, inferredIntent: "retry" };
  }

  // Anaphora detection: "it", "that", "that part", "this source", etc.
  if (/\b(it|that|that part|this source|the second part|what about the document)\b/.test(clean)) {
    return { isFollowUp: true };
  }

  return { isFollowUp: false };
}
