// Ask mode — the Zayn assistant. A focused chat with the document, plus
// quick actions for explain / summarize / study-questions. Rendered inside
// the Workspace panel; a document is always selected here.

import { useState, useRef, useEffect } from "react";
import type { FormEvent, MouseEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type {
  AssistantMode,
  AssistantStatusResponse,
  AskDocumentResponse,
  ArtifactType,
  ConversationMessage,
  ConversationSummaryResponse,
  DrillItem,
  DocumentLearningProfileResponse,
  LearningProfileId,
  LearningProfilesStatusResponse,
  LocalTask,
  MessageTtsResponse,
  ReaderSelection,
  StudyArtifact,
  WeakPoint,
  ZaynAction,
  ZaynContextTrace,
  ZaynConversation,
} from "../types";
import {
  ApiError,
  cancelAction,
  confirmAction,
  createConversation,
  createArtifactFromConversation,
  createDrillItem,
  createWeakPoint,
  deleteConversation,
  getConversationMessages,
  getConversationSummary,
  getDocumentLearningProfile,
  getLearningProfilesStatus,
  generateMessageTts,
  listConversations,
  refreshConversationSummary,
  updateConversation,
  updateAction,
  updateDocumentLearningProfile,
} from "../api/client";
import { messageOf } from "../format";
import { TaskComposerModal, type TaskComposerInitial } from "./TaskComposerModal";
import { KnowledgeWeaveModal } from "./KnowledgeWeaveModal";

interface AssistantPanelProps {
  documentId: string | null;
  activeSegmentId: string | null;
  status: AssistantStatusResponse | null;
  onAsk: (
    mode: AssistantMode,
    question: string,
    conversationId: string,
  ) => Promise<AskDocumentResponse | string>;
  onAssistantAudioPlay?: () => void;
  selectedContext?: ReaderSelection | null;
  onClearSelection?: () => void;
}

const THINKING_PHRASES: Record<AssistantMode, string[]> = {
  ask: [
    "Finding the shape of the question...",
    "Pulling the useful context together...",
    "Separating the main point from the noise...",
    "Preparing a clear answer...",
  ],
  teach: [
    "Building the big map...",
    "Translating the hard terms...",
    "Connecting the pieces...",
    "Preparing a small drill...",
  ],
  drill: [
    "Choosing a focused question...",
    "Checking the weak point...",
    "Preparing immediate feedback...",
    "Building the next step...",
  ],
  source_check: [
    "Separating claim from evidence...",
    "Looking for what needs support...",
    "Checking assumptions...",
    "Preparing a careful answer...",
  ],
  notes: [
    "Turning this into structured notes...",
    "Finding the headings...",
    "Creating useful links...",
    "Compressing without losing meaning...",
  ],
  driving_lecture: [
    "Turning this into a flowing explanation...",
    "Building a listenable path...",
    "Adding signposts...",
    "Preparing a calm lecture...",
  ],
};

const FOLLOW_UPS: Record<AssistantMode, { label: string; mode: AssistantMode; text: string }[]> = {
  ask: [
    { label: "Teach this", mode: "teach", text: "Teach me this with the big map first." },
    { label: "Drill me", mode: "drill", text: "Drill me on this one question at a time." },
    { label: "Make notes", mode: "notes", text: "Turn this into structured study notes." },
    { label: "Explain simpler", mode: "teach", text: "Explain this more simply and contrast the key terms." },
  ],
  teach: [
    { label: "Drill me", mode: "drill", text: "Drill me on the weakest point here." },
    { label: "Give example", mode: "teach", text: "Give me a concrete example of this." },
    { label: "Contrast terms", mode: "teach", text: "Contrast the terms I might confuse here." },
    { label: "Make notes", mode: "notes", text: "Convert this teaching into concise notes." },
  ],
  drill: [
    { label: "Next question", mode: "drill", text: "Ask me the next slightly harder question." },
    { label: "Repair weak point", mode: "teach", text: "Repair the weak point in my understanding." },
  ],
  source_check: [
    { label: "Make claim map", mode: "source_check", text: "Make a claim map from this." },
    { label: "What source proves this?", mode: "source_check", text: "What source would prove or disprove this?" },
    { label: "Show assumptions", mode: "source_check", text: "Show the hidden assumptions here." },
  ],
  notes: [
    { label: "Refine notes", mode: "notes", text: "Refine these notes into a cleaner Obsidian structure." },
    { label: "Make flashcards", mode: "notes", text: "Turn these notes into flashcards." },
  ],
  driving_lecture: [
    { label: "Recap", mode: "driving_lecture", text: "Give me a shorter spoken recap." },
    { label: "Drill after listening", mode: "drill", text: "Drill me on the lecture." },
  ],
};

function modeLabel(mode: string): string {
  const labels: Record<AssistantMode, string> = {
    ask: "Ask",
    teach: "Teach",
    drill: "Drill",
    source_check: "Source-check",
    notes: "Notes",
    driving_lecture: "Driving lecture",
  };
  return labels[mode as AssistantMode] ?? mode;
}

export function AssistantPanel({
  documentId,
  activeSegmentId,
  status,
  onAsk,
  onAssistantAudioPlay,
  selectedContext,
  onClearSelection,
}: AssistantPanelProps) {
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<AssistantMode>("ask");
  const [thinkingIndex, setThinkingIndex] = useState(0);
  const [thinkingStartedAt, setThinkingStartedAt] = useState<number | null>(null);
  const [conversations, setConversations] = useState<ZaynConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [learningProfiles, setLearningProfiles] =
    useState<LearningProfilesStatusResponse | null>(null);
  const [documentLearningProfile, setDocumentLearningProfile] =
    useState<DocumentLearningProfileResponse | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);
  const [summary, setSummary] = useState<ConversationSummaryResponse | null>(null);
  const [isMemoryOpen, setIsMemoryOpen] = useState(false);
  const [isRefreshingSummary, setIsRefreshingSummary] = useState(false);
  const [savedArtifactsByMessage, setSavedArtifactsByMessage] = useState<
    Record<string, StudyArtifact>
  >({});
  const [savedWeakPointsByMessage, setSavedWeakPointsByMessage] = useState<
    Record<string, WeakPoint>
  >({});
  const [savedDrillsByMessage, setSavedDrillsByMessage] = useState<
    Record<string, DrillItem>
  >({});
  const [proposedActions, setProposedActions] = useState<ZaynAction[]>([]);
  const [createdTasksByMessage, setCreatedTasksByMessage] = useState<
    Record<string, LocalTask>
  >({});
  const [taskComposer, setTaskComposer] = useState<{
    title: string;
    initial: TaskComposerInitial;
    sourceMessageId?: string;
    action?: ZaynAction;
  } | null>(null);
  const [messageAudio, setMessageAudio] = useState<
    Record<string, { response?: MessageTtsResponse; loading?: boolean; error?: string; playing?: boolean }>
  >({});
  const [actionFeedback, setActionFeedback] = useState<Record<string, string>>({});
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [weaveMessage, setWeaveMessage] = useState<ConversationMessage | null>(null);
  const [isWeavingSelection, setIsWeavingSelection] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const messageAudioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const detailsMenuRef = useRef<HTMLDetailsElement>(null);

  // Clear and reload document-scoped conversations when switching documents.
  useEffect(() => {
    setQuestion("");
    setError(null);
    setConversations([]);
    setActiveConversationId(null);
    setDocumentLearningProfile(null);
    setMessages([]);
    setSummary(null);
    setSavedArtifactsByMessage({});
    setSavedWeakPointsByMessage({});
    setSavedDrillsByMessage({});
    setProposedActions([]);
    setCreatedTasksByMessage({});
    if (documentId) {
      void reloadConversations(documentId);
      void reloadLearningProfiles(documentId);
    }
  }, [documentId]);

  useEffect(() => {
    if (!documentId || !activeConversationId) return;
    setIsLoadingConversation(true);
    getConversationMessages(documentId, activeConversationId)
      .then((res) => {
        setMessages(res.messages);
        setSummary({
          document_id: documentId,
          conversation_id: activeConversationId,
          summary: res.conversation.summary ?? "",
          summary_updated_at: res.conversation.summary_updated_at ?? null,
          last_summarized_message_id: res.conversation.last_summarized_message_id ?? null,
          message_count: res.messages.length,
          memory_items: res.conversation.memory_items ?? [],
        });
        setConversations((current) =>
          current.map((item) =>
            item.id === res.conversation.id ? res.conversation : item,
          ),
        );
      })
      .catch((err) => setError(messageOf(err)))
      .finally(() => setIsLoadingConversation(false));
  }, [documentId, activeConversationId]);

  useEffect(() => {
    if (!isAsking) {
      setThinkingIndex(0);
      setThinkingStartedAt(null);
      return;
    }
    setThinkingStartedAt(Date.now());
    const timer = window.setInterval(() => {
      setThinkingIndex((current) => current + 1);
    }, 2200);
    return () => window.clearInterval(timer);
  }, [isAsking]);

  useEffect(() => {
    if (error && errorRef.current) {
      errorRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [error]);

  // Auto-prepare TTS for the most recent assistant message once Zayn finishes responding.
  useEffect(() => {
    if (isAsking) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant") return;
    void prepareMessageAudio(last);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, isAsking]);

  async function reloadConversations(docId: string) {
    try {
      const res = await listConversations(docId);
      setConversations(res.conversations);
      setActiveConversationId((current) => current ?? res.conversations[0]?.id ?? null);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function reloadLearningProfiles(docId: string) {
    try {
      const [status, selected] = await Promise.all([
        getLearningProfilesStatus(),
        getDocumentLearningProfile(docId),
      ]);
      setLearningProfiles(status);
      setDocumentLearningProfile(selected);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleLearningProfileChange(profileId: LearningProfileId) {
    if (!documentId) return;
    try {
      const selected = await updateDocumentLearningProfile(documentId, profileId);
      setDocumentLearningProfile(selected);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleNewChat() {
    if (!documentId) return;
    setError(null);
    try {
      const res = await createConversation(documentId);
      setConversations((current) => [res.conversation, ...current]);
      setActiveConversationId(res.conversation.id);
      setMessages([]);
      setSummary(null);
      setQuestion("");
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleRenameChat() {
    if (!documentId || !activeConversationId) return;
    const active = conversations.find((item) => item.id === activeConversationId);
    const title = window.prompt("Rename chat", active?.title ?? "New chat");
    if (title === null) return;
    try {
      const res = await updateConversation(documentId, activeConversationId, { title });
      setConversations((current) =>
        current.map((item) => item.id === activeConversationId ? res.conversation : item),
      );
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleDeleteChat() {
    if (!documentId || !activeConversationId) return;
    setShowDeleteConfirm(false);
    try {
      await deleteConversation(documentId, activeConversationId);
      const remaining = conversations.filter((item) => item.id !== activeConversationId);
      setConversations(remaining);
      setSummary(null);
      setMessages([]);
      if (remaining.length > 0) {
        setActiveConversationId(remaining[0].id);
      } else {
        setActiveConversationId(null);
        // Backend auto-creates a default conversation; reload to surface it.
        void reloadConversations(documentId);
      }
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleAsk(m: AssistantMode, q?: string) {
    if (!documentId || !status?.configured) return;
    if (!q?.trim()) return;
    let conversationId = activeConversationId;
    if (!conversationId) {
      const res = await createConversation(documentId);
      conversationId = res.conversation.id;
      setConversations((current) => [res.conversation, ...current]);
      setActiveConversationId(conversationId);
    }

    setIsAsking(true);
    setError(null);
    setErrorDetails(null);
    setQuestion("");

    try {
      const result = await onAsk(m, q, conversationId);
      if (typeof result !== "string") {
        setMessages(result.messages ?? []);
        setProposedActions(result.proposed_actions ?? []);
        if (result.conversation) {
          setSummary({
            document_id: documentId,
            conversation_id: result.conversation.id,
            summary: result.conversation.summary ?? result.summary ?? "",
            summary_updated_at: result.conversation.summary_updated_at ?? result.summary_updated_at ?? null,
            last_summarized_message_id: result.conversation.last_summarized_message_id ?? null,
            message_count: result.messages?.length ?? result.conversation.message_count ?? 0,
            memory_items: result.conversation.memory_items ?? [],
          });
        }
        if (result.conversation) {
          const updatedConversation = result.conversation;
          setConversations((current) => {
            const rest = current.filter((item) => item.id !== updatedConversation.id);
            return [updatedConversation, ...rest];
          });
          setActiveConversationId(updatedConversation.id);
        }
      } else {
        const res = await getConversationMessages(documentId, conversationId);
        setMessages(res.messages);
        const summaryRes = await getConversationSummary(documentId, conversationId);
        setSummary(summaryRes);
      }
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiError) {
        setErrorDetails(JSON.stringify(err.detail, null, 2));
      }
    } finally {
      setIsAsking(false);
      setMode("ask");
      setTimeout(
        () => endRef.current?.scrollIntoView({ behavior: "smooth" }),
        100,
      );
    }
  }

  function handleSend(e: FormEvent) {
    e.preventDefault();
    handleAsk(mode, question);
  }

  function thinkingStatus(): string {
    if (!thinkingStartedAt) return "Reading your question";
    const elapsed = Date.now() - thinkingStartedAt;
    if (elapsed < 1200) return "Reading your question";
    if (elapsed < 3500) return "Gathering document context";
    if (elapsed < 9000) return "Calling the language model";
    return "Preparing response";
  }

  function queueFollowUp(nextMode: AssistantMode, text: string) {
    void nextMode;
    setMode("ask");
    setQuestion(text);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  async function handleRefreshSummary() {
    if (!documentId || !activeConversationId) return;
    setIsRefreshingSummary(true);
    setError(null);
    try {
      const result = await refreshConversationSummary(documentId, activeConversationId);
      setSummary(result);
      if (result.conversation) {
        setConversations((current) =>
          current.map((item) =>
            item.id === result.conversation?.id ? result.conversation : item,
          ),
        );
      }
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiError) {
        setErrorDetails(JSON.stringify(err.detail, null, 2));
      }
    } finally {
      setIsRefreshingSummary(false);
    }
  }

  function setActionFeedbackFor(messageId: string, label: string) {
    setActionFeedback((current) => ({ ...current, [messageId]: label }));
    window.setTimeout(() => {
      setActionFeedback((current) => {
        const next = { ...current };
        delete next[messageId];
        return next;
      });
    }, 2500);
  }

  function closeMessageMenu(e: MouseEvent) {
    const details = (e.currentTarget as HTMLElement).closest("details");
    if (details) (details as HTMLDetailsElement).open = false;
  }

  function artifactTitleFromMessage(message: ConversationMessage, fallback: string): string {
    const lines = message.content
      .split("\n")
      .map((line) => line.replace(/^#+\s*/, "").trim())
      .filter(Boolean);
    const residue = /^(sure|okay|alright|great question|here'?s|let'?s|let’s|hope this helps)/i;
    const heading = lines.find((line) =>
      !residue.test(line)
      && line.length > 8
      && !line.endsWith("?")
      && !line.startsWith("**")
    );
    const boldTerms = message.content.match(/^\*\*([^*\n]{2,80})\*\*/gm) ?? [];
    if (boldTerms.length >= 3) return "Glossary of Key Terms";
    return (heading || fallback).slice(0, 70);
  }

  async function saveAssistantMessageAsArtifact(
    message: ConversationMessage,
    type: ArtifactType,
  ) {
    if (!documentId || !activeConversationId) {
      setError("Open a document first to use this action.");
      return;
    }
    setError(null);
    try {
      const result = await createArtifactFromConversation(documentId, {
        conversation_id: activeConversationId,
        type,
        title: artifactTitleFromMessage(message, type.replace(/_/g, " ")),
        content_markdown: message.content,
        source_message_ids: [message.id],
        metadata: {
          source: "assistant_message",
          mode: message.mode,
        },
      });
      setSavedArtifactsByMessage((current) => ({
        ...current,
        [message.id]: result.artifact,
      }));
      setActionFeedbackFor(message.id, type === "note" ? "Saved as Note ✓" : "Saved as Artifact ✓");
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiError) {
        setErrorDetails(JSON.stringify(err.detail, null, 2));
      }
    }
  }

  async function saveAssistantMessageAsWeakPoint(message: ConversationMessage) {
    if (!documentId || !activeConversationId) {
      setError("Open a document first to use this action.");
      return;
    }
    setError(null);
    try {
      const title = artifactTitleFromMessage(message, "Weak point");
      const result = await createWeakPoint(documentId, {
        title,
        description: message.content.slice(0, 900),
        source_conversation_id: activeConversationId,
        source_message_ids: [message.id],
        source_segment_ids: message.context_segment_ids ?? [],
        mastery: "new",
        tags: ["from_zayn"],
      });
      setSavedWeakPointsByMessage((current) => ({
        ...current,
        [message.id]: result.weak_point,
      }));
      setActionFeedbackFor(message.id, "Saved as Weak Point ✓");
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiError) {
        setErrorDetails(JSON.stringify(err.detail, null, 2));
      }
    }
  }

  async function makeDrillFromAssistantMessage(message: ConversationMessage) {
    if (!documentId) {
      setError("Open a document first to use this action.");
      return;
    }
    setError(null);
    try {
      const title = artifactTitleFromMessage(message, "Zayn response");
      const result = await createDrillItem(documentId, {
        question: `Explain the key idea from "${title}" in your own words.`,
        expected_answer: message.content.slice(0, 900),
      });
      setSavedDrillsByMessage((current) => ({
        ...current,
        [message.id]: result.drill_item,
      }));
      setActionFeedbackFor(message.id, "Drill queued ✓");
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiError) {
        setErrorDetails(JSON.stringify(err.detail, null, 2));
      }
    }
  }

  function titleFromMessage(message: ConversationMessage, fallback: string): string {
    return artifactTitleFromMessage(message, fallback).replace(/^[-*]\s*/, "");
  }

  function createTaskFromMessage(message: ConversationMessage, kind: "task" | "follow_up") {
    if (!documentId) {
      setError("Open a document first to use this action.");
      return;
    }
    const title = titleFromMessage(
      message,
      kind === "follow_up" ? "Follow up from Zayn" : "Task from Zayn",
    );
    setTaskComposer({
      title: kind === "follow_up" ? "Create Follow-up" : "Create Task",
      sourceMessageId: message.id,
      initial: {
        title,
        description: message.content.slice(0, 900),
        kind,
        priority: "normal",
        document_id: documentId,
        conversation_id: activeConversationId,
        source_message_ids: [message.id],
        tags: ["from_zayn_message"],
      },
    });
  }

  async function handleConfirmAction(action: ZaynAction) {
    if (action.type === "create_calendar_event" || action.type === "create_apple_reminder") {
      setError("Calendar and Apple Reminders are future permissioned integrations. Create a local Zayn task instead.");
      return;
    }
    setError(null);
    try {
      const result = await confirmAction(action.id);
      setProposedActions((current) =>
        current.map((item) => item.id === action.id ? result.action : item),
      );
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiError) {
        setErrorDetails(JSON.stringify(err.detail, null, 2));
      }
    }
  }

  async function handleCancelAction(action: ZaynAction) {
    setError(null);
    try {
      const result = await cancelAction(action.id);
      setProposedActions((current) =>
        current.map((item) => item.id === action.id ? result.action : item),
      );
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleEditAction(action: ZaynAction) {
    const payload = action.payload ?? {};
    if (action.type === "create_calendar_event" || action.type === "create_apple_reminder") {
      setError("External calendar/reminder actions are not editable in this local task phase.");
      return;
    }
    setTaskComposer({
      title: action.type === "create_follow_up"
          ? "Edit Follow-up"
          : "Edit Task",
      action,
      initial: {
        title: String(payload.title ?? action.title ?? ""),
        description: String(payload.description ?? payload.notes ?? action.description ?? ""),
        kind: action.type === "create_follow_up" ? "follow_up" : "task",
        priority: (payload.priority as "low" | "normal" | "high") ?? "normal",
        due_date: (payload.due_date as string | null) ?? null,
        reminder_at: (payload.reminder_at as string | null) ?? null,
        document_id: (payload.document_id as string | null) ?? documentId,
        conversation_id: (payload.conversation_id as string | null) ?? activeConversationId,
        source_message_ids: (payload.source_message_ids as string[]) ?? [],
        tags: (payload.tags as string[]) ?? ["from_zayn_action"],
        metadata: (payload.metadata as Record<string, unknown>) ?? {},
      },
    });
  }

  function traceForMessage(message: ConversationMessage): ZaynContextTrace | null {
    const trace = message.metadata?.context_trace;
    if (!trace || typeof trace !== "object") return null;
    return trace as ZaynContextTrace;
  }

  function traceSummary(trace: ZaynContextTrace): string {
    const parts = [];
    if (trace.document_context_strategy === "whole_document") parts.push("whole-document map");
    else if (trace.document_context_strategy === "section") parts.push("section");
    else if (trace.included_context.document) parts.push("document");
    if (trace.included_context.thread_memory) parts.push("memory");
    if (trace.personal_context_used) parts.push("personal context");
    if (trace.section_summary_count) parts.push(`${trace.section_summary_count} section summaries`);
    if (trace.tasks_included_count) parts.push(`${trace.tasks_included_count} task${trace.tasks_included_count === 1 ? "" : "s"}`);
    if (trace.apple_calendar_events_count) parts.push(`${trace.apple_calendar_events_count} calendar`);
    if (trace.apple_reminders_count) parts.push(`${trace.apple_reminders_count} reminders`);
    if (trace.activity_events_included_count) parts.push(`${trace.activity_events_included_count} activity`);
    if (trace.obsidian_search_results_count) parts.push(`${trace.obsidian_search_results_count} notes`);
    return parts.length ? `Used ${parts.join(", ")}` : "Used current conversation";
  }

  async function prepareMessageAudio(message: ConversationMessage): Promise<MessageTtsResponse | null> {
    if (!documentId || !activeConversationId || message.role !== "assistant") return null;
    const existing = messageAudio[message.id]?.response;
    if (existing) return existing;
    setMessageAudio((current) => ({
      ...current,
      [message.id]: { ...current[message.id], loading: true, error: undefined },
    }));
    try {
      const response = await generateMessageTts(documentId, activeConversationId, message.id);
      setMessageAudio((current) => ({
        ...current,
        [message.id]: { ...current[message.id], response, loading: false },
      }));
      return response;
    } catch (err) {
      setMessageAudio((current) => ({
        ...current,
        [message.id]: { ...current[message.id], loading: false, error: messageOf(err) },
      }));
      return null;
    }
  }

  async function toggleMessageAudio(message: ConversationMessage) {
    if (message.role !== "assistant") return;
    let response = messageAudio[message.id]?.response;
    if (!response) {
      const prepared = await prepareMessageAudio(message);
      if (!prepared) return;
      response = prepared;
    }
    window.setTimeout(() => {
      const audio = messageAudioRefs.current[message.id];
      if (!audio) return;
      if (!audio.paused) {
        audio.pause();
        setMessageAudio((current) => ({
          ...current,
          [message.id]: { ...current[message.id], playing: false },
        }));
        return;
      }
      Object.entries(messageAudioRefs.current).forEach(([id, other]) => {
        if (id !== message.id) other?.pause();
      });
      onAssistantAudioPlay?.();
      void audio.play().then(() => {
        setMessageAudio((current) => ({
          ...current,
          [message.id]: { ...current[message.id], playing: true },
        }));
      }).catch((err) => {
        setMessageAudio((current) => ({
          ...current,
          [message.id]: { ...current[message.id], error: messageOf(err), playing: false },
        }));
      });
    }, 0);
  }

  function replayMessageAudio(message: ConversationMessage) {
    const audio = messageAudioRefs.current[message.id];
    if (!audio) return;
    audio.currentTime = 0;
    onAssistantAudioPlay?.();
    void audio.play();
    setMessageAudio((current) => ({
      ...current,
      [message.id]: { ...current[message.id], playing: true },
    }));
  }

  const latestAssistantMode =
    [...messages].reverse().find((msg) => msg.role === "assistant")?.mode ?? mode;
  const activeFollowUps = FOLLOW_UPS[latestAssistantMode as AssistantMode] ?? FOLLOW_UPS.ask;
  const selectedLensLabel =
    documentLearningProfile?.selected_profile === "academic_study"
      ? learningProfiles?.profiles.academic_study.label ?? "Academic Study"
      : learningProfiles?.profiles.deep_learning.label ?? "Deep Learning";
  const contextLabel = activeSegmentId ? "Selected passage" : "Current document";

  function fillPrompt(text: string) {
    setQuestion(text);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  if (!status?.configured) {
    return (
      <section className="zayn-panel zayn-panel-unconfigured">
        <div className="zayn-empty-state">
          <div className="zayn-empty-mark" aria-hidden="true">Z</div>
          <h3>Zayn is waiting for an LLM</h3>
          <p>
            The assistant is not configured yet. Add an LLM provider and API
            key in Settings to ask Zayn about this document.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="zayn-panel">
      <div className="zayn-panel-top">
        <div className="zayn-context-strip" aria-label="Current Zayn context">
          <span className="zayn-chip">Context: {contextLabel}</span>
          <label className="zayn-chip zayn-chip-select">
            <span>Lens:</span>
            <select
              value={documentLearningProfile?.selected_profile ?? "deep_learning"}
              onChange={(event) =>
                handleLearningProfileChange(event.target.value as LearningProfileId)}
              disabled={isAsking}
              aria-label={`Learning lens: ${selectedLensLabel}`}
            >
              <option value="deep_learning">
                {learningProfiles?.profiles.deep_learning.label ?? "Deep Learning"}
              </option>
              <option value="academic_study">
                {learningProfiles?.profiles.academic_study.label ?? "Academic Study"}
              </option>
            </select>
          </label>
          <button
            type="button"
            className="zayn-chip zayn-chip-button"
            onClick={() => setIsMemoryOpen((open) => !open)}
          >
            {summary?.summary ? "Memory ready" : "Thread memory"}
          </button>
        </div>

        <div className="zayn-thread-row">
          <select
            className="zayn-thread-select"
            value={activeConversationId ?? ""}
            onChange={(event) => setActiveConversationId(event.target.value || null)}
            disabled={isAsking || isLoadingConversation}
            aria-label="Conversation"
          >
            {conversations.map((conversation) => (
              <option key={conversation.id} value={conversation.id}>
                {conversation.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="zayn-icon-btn"
            onClick={handleNewChat}
            disabled={isAsking}
            aria-label="New chat"
            title="New chat"
          >
            +
          </button>
          <details className="zayn-more-menu" ref={detailsMenuRef}>
            <summary aria-label="Conversation actions">...</summary>
            <div className="zayn-menu-popover">
              <button
                type="button"
                onClick={handleRenameChat}
                disabled={isAsking || !activeConversationId}
              >
                Rename chat
              </button>
              <button
                type="button"
                onClick={() => {
                  if (detailsMenuRef.current) detailsMenuRef.current.open = false;
                  setShowDeleteConfirm(true);
                }}
                disabled={isAsking || !activeConversationId}
              >
                Delete chat
              </button>
            </div>
          </details>
        </div>

        {showDeleteConfirm && (
          <div className="zayn-delete-confirm">
            <span>Delete this chat permanently?</span>
            <div className="zayn-delete-actions">
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setShowDeleteConfirm(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={handleDeleteChat}
              >
                Delete
              </button>
            </div>
          </div>
        )}

        {isMemoryOpen && (
          <div className="thread-memory-card">
            <div className="thread-memory-head">
              <div>
                <div className="thread-memory-title">Thread Summary</div>
                <div className="ws-note">
                  Zayn uses this quietly so longer chats stay coherent.
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleRefreshSummary}
                disabled={isRefreshingSummary}
              >
                {isRefreshingSummary ? "Refreshing..." : "Refresh"}
              </button>
            </div>
            {summary?.summary ? (
              <>
                <div className="thread-memory-body">{summary.summary}</div>
                <div className="chip-row">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => navigator.clipboard.writeText(summary.summary)}
                  >
                    Copy summary
                  </button>
                </div>
              </>
            ) : (
              <p className="ws-note">
                Zayn will summarize longer conversations automatically. You can
                refresh memory now once this thread has enough context.
              </p>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="zayn-inline-error" ref={errorRef}>
          <div>{error}</div>
          <div className="ws-note">
            Check Settings → Assistant and use Test connection.
          </div>
          {errorDetails && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => navigator.clipboard.writeText(errorDetails)}
            >
              Copy error details
            </button>
          )}
        </div>
      )}

      <div className="zayn-timeline">
        {error && (
          <div className="zayn-timeline-spacer" aria-hidden="true" />
        )}
        {messages.length === 0 && !isAsking && !isLoadingConversation && (
          <div className="zayn-empty-state">
            <div className="zayn-empty-mark" aria-hidden="true">Z</div>
            <h3>Start a thread with Zayn</h3>
            <p>
              Ask about this document, challenge an argument, turn a section into notes,
              or dictate a question from Companion voice.
            </p>
            <div className="zayn-suggestion-row">
              <button
                type="button"
                onClick={() => fillPrompt("What is this document really about?")}
              >
                What is this really about?
              </button>
              <button
                type="button"
                onClick={() => fillPrompt("Explain the selected passage in plain language.")}
              >
                Explain selected passage
              </button>
              <button
                type="button"
                onClick={() => fillPrompt("Make this into concise Obsidian-style notes.")}
              >
                Make notes
              </button>
              <button
                type="button"
                onClick={() => fillPrompt("What should I pay attention to while reading this?")}
              >
                What matters here?
              </button>
            </div>
          </div>
        )}
        {isLoadingConversation && <p className="list-empty">Loading chat...</p>}
        <div className="chat-list">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`bubble ${msg.role === "user" ? "user" : "assistant"}`}
            >
              <div className="bubble-meta">
                {msg.role === "user" ? "You" : "Zayn"}
                {msg.mode !== "ask" && (
                  <span className="bubble-mode"> · {modeLabel(msg.mode)}</span>
                )}
              </div>
              <div className="bubble-body">
                {msg.role === "assistant" ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {msg.content}
                  </ReactMarkdown>
                ) : (
                  msg.content
                )}
              </div>
              {msg.role === "assistant" && (
                <div className="chat-audio-player">
                  <button
                    type="button"
                    className="chat-audio-btn"
                    onClick={() => toggleMessageAudio(msg)}
                    disabled={messageAudio[msg.id]?.loading}
                  >
                    {messageAudio[msg.id]?.loading
                      ? "Preparing voice..."
                      : messageAudio[msg.id]?.playing
                        ? "Pause"
                        : "Listen"}
                  </button>
                  {messageAudio[msg.id]?.response && (
                    <>
                      <button
                        type="button"
                        className="chat-audio-btn subtle"
                        onClick={() => replayMessageAudio(msg)}
                      >
                        Replay
                      </button>
                      <audio
                        ref={(node) => {
                          messageAudioRefs.current[msg.id] = node;
                        }}
                        src={messageAudio[msg.id]?.response?.audio_url}
                        preload="metadata"
                        onEnded={() =>
                          setMessageAudio((current) => ({
                            ...current,
                            [msg.id]: { ...current[msg.id], playing: false },
                          }))}
                        onPause={() =>
                          setMessageAudio((current) => ({
                            ...current,
                            [msg.id]: { ...current[msg.id], playing: false },
                          }))}
                        onPlay={() =>
                          {
                            onAssistantAudioPlay?.();
                            setMessageAudio((current) => ({
                              ...current,
                              [msg.id]: { ...current[msg.id], playing: true },
                            }));
                          }}
                        controls
                      />
                      {messageAudio[msg.id]?.response?.cached && (
                        <span className="chat-audio-cache">cached</span>
                      )}
                    </>
                  )}
                  {messageAudio[msg.id]?.error && (
                    <span className="chat-audio-error">{messageAudio[msg.id]?.error}</span>
                  )}
                </div>
              )}
              {msg.role === "assistant" &&
                msg.context_segment_ids &&
                msg.context_segment_ids.length > 0 && (
                  <div className="bubble-sources">
                    Used {msg.context_segment_ids.length} document segment
                    {msg.context_segment_ids.length === 1 ? "" : "s"}
                  </div>
                )}
              {msg.role === "assistant" && traceForMessage(msg) && (
                <details className="tool-trace">
                  <summary>{traceSummary(traceForMessage(msg)!)}</summary>
                  <div className="tool-trace-grid">
                    {traceForMessage(msg)!.document_context_strategy && (
                      <>
                        <span>Document strategy</span>
                        <strong>{traceForMessage(msg)!.document_context_strategy}</strong>
                      </>
                    )}
                    {traceForMessage(msg)!.document_coverage && (
                      <>
                        <span>Coverage</span>
                        <strong>
                          {traceForMessage(msg)!.document_coverage?.parsed_page_count}/
                          {traceForMessage(msg)!.document_coverage?.page_count} pages
                        </strong>
                      </>
                    )}
                    {traceForMessage(msg)!.section_summary_count !== undefined && (
                      <>
                        <span>Section summaries</span>
                        <strong>{traceForMessage(msg)!.section_summary_count ?? 0}</strong>
                      </>
                    )}
                    <span>Document context</span>
                    <strong>{traceForMessage(msg)!.document_context_count} segments</strong>
                    <span>Thread memory</span>
                    <strong>{traceForMessage(msg)!.included_context.thread_memory ? "included" : "not used"}</strong>
                    <span>Personal context</span>
                    <strong>{traceForMessage(msg)!.personal_context_used ? "included" : "not used"}</strong>
                    <span>Learning lens</span>
                    <strong>{traceForMessage(msg)!.learning_profile_id}</strong>
                    <span>Tasks</span>
                    <strong>{traceForMessage(msg)!.tasks_included_count}</strong>
                    <span>Calendar</span>
                    <strong>{traceForMessage(msg)!.apple_calendar_events_count ?? 0}</strong>
                    <span>Apple Reminders</span>
                    <strong>{traceForMessage(msg)!.apple_reminders_count ?? 0}</strong>
                    <span>Activity</span>
                    <strong>{traceForMessage(msg)!.activity_events_included_count ?? 0}</strong>
                    <span>Weak points</span>
                    <strong>{traceForMessage(msg)!.weak_points_included_count}</strong>
                    <span>Obsidian search</span>
                    <strong>{traceForMessage(msg)!.obsidian_search_results_count} notes</strong>
                    <span>Actions suggested</span>
                    <strong>{traceForMessage(msg)!.proposed_actions_count}</strong>
                  </div>
                </details>
              )}
              <details className="message-actions-menu">
                <summary aria-label="Message actions">...</summary>
                <div className="zayn-menu-popover message-menu-popover">
                  <button
                    type="button"
                    onClick={(e) => { closeMessageMenu(e); createTaskFromMessage(msg, "task"); }}
                  >
                    Create task
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { closeMessageMenu(e); createTaskFromMessage(msg, "follow_up"); }}
                  >
                    Create follow-up
                  </button>
                  {msg.role === "assistant" && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => { closeMessageMenu(e); void saveAssistantMessageAsArtifact(msg, "note"); }}
                      >
                        Save as Note
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { closeMessageMenu(e); void saveAssistantMessageAsArtifact(msg, "other"); }}
                      >
                        Save as Artifact
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { closeMessageMenu(e); void saveAssistantMessageAsWeakPoint(msg); }}
                      >
                        Save as Weak Point
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { closeMessageMenu(e); void makeDrillFromAssistantMessage(msg); }}
                      >
                        Make Drill
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { closeMessageMenu(e); setWeaveMessage(msg); }}
                      >
                        Distill to Obsidian
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={async (e) => {
                      closeMessageMenu(e);
                      try {
                        await navigator.clipboard.writeText(msg.content);
                      } catch {
                        const ta = document.createElement("textarea");
                        ta.value = msg.content;
                        ta.style.position = "fixed";
                        ta.style.opacity = "0";
                        document.body.appendChild(ta);
                        ta.select();
                        document.execCommand("copy");
                        document.body.removeChild(ta);
                      }
                      setActionFeedbackFor(msg.id, "Copied ✓");
                    }}
                  >
                    Copy
                  </button>
                </div>
              </details>
              {actionFeedback[msg.id] && (
                <div className="action-feedback-chip">{actionFeedback[msg.id]}</div>
              )}
              {createdTasksByMessage[msg.id] && (
                <div className="artifact-chat-card action-result-card">
                  <div>
                    <div className="artifact-chat-kicker">
                      {createdTasksByMessage[msg.id].kind === "follow_up"
                        ? "Follow-up created"
                        : "Task created"}
                    </div>
                    <div className="artifact-chat-title">
                      {createdTasksByMessage[msg.id].title}
                    </div>
                  </div>
                  <span className="status-pill ok">Tasks</span>
                </div>
              )}
              {msg.role === "assistant" && savedArtifactsByMessage[msg.id] && (
                <div className="artifact-chat-card">
                  <div>
                    <div className="artifact-chat-kicker">
                      {savedArtifactsByMessage[msg.id].type === "note"
                        ? "Saved note"
                        : "Created artifact"}
                    </div>
                    <div className="artifact-chat-title">
                      {savedArtifactsByMessage[msg.id].title}
                    </div>
                  </div>
                  <span className="status-pill ok">
                    {savedArtifactsByMessage[msg.id].obsidian_path
                      ? "Synced to Obsidian"
                      : "Saved locally"}
                  </span>
                </div>
              )}
              {msg.role === "assistant" && savedWeakPointsByMessage[msg.id] && (
                <div className="artifact-chat-card">
                  <div>
                    <div className="artifact-chat-kicker">Saved weak point</div>
                    <div className="artifact-chat-title">
                      {savedWeakPointsByMessage[msg.id].title}
                    </div>
                  </div>
                  <span className="status-pill ok">Miss List</span>
                </div>
              )}
              {msg.role === "assistant" && savedDrillsByMessage[msg.id] && (
                <div className="artifact-chat-card">
                  <div>
                    <div className="artifact-chat-kicker">Queued drill</div>
                    <div className="artifact-chat-title">
                      {savedDrillsByMessage[msg.id].question}
                    </div>
                  </div>
                  <span className="status-pill ok">Drill Queue</span>
                </div>
              )}
            </div>
          ))}
          {isAsking && (
            <div className="bubble assistant">
              <div className="bubble-meta">Zayn</div>
              <div className="bubble-body bubble-thinking">
                <strong>{thinkingStatus()}</strong>
                {"\n"}
                {THINKING_PHRASES[mode][thinkingIndex % THINKING_PHRASES[mode].length]}
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {proposedActions.length > 0 && (
          <div className="action-card-list">
            {proposedActions.map((action) => (
              <article key={action.id} className={`action-card action-${action.status}`}>
                <div className="action-card-top">
                  <div>
                    <div className="action-card-kicker">{action.label}</div>
                    <div className="action-card-title">{action.title}</div>
                  </div>
                  <span className="status-pill">{action.status}</span>
                </div>
                {action.description && (
                  <p className="action-card-description">{action.description}</p>
                )}
                {action.status === "proposed" ? (
                  <div className="action-card-actions">
                    {(action.type === "create_calendar_event" || action.type === "create_apple_reminder") ? (
                      <button type="button" className="btn btn-sm btn-ghost" disabled>
                        Future permissioned action
                      </button>
                    ) : (
                      <>
                    <button
                      type="button"
                      className="btn btn-sm btn-accent"
                      onClick={() => handleConfirmAction(action)}
                    >
                      Create
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => handleEditAction(action)}
                    >
                      Edit
                    </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => handleCancelAction(action)}
                    >
                      Dismiss
                    </button>
                  </div>
                ) : (
                  <div className="action-card-done">
                    {action.status === "completed" ? `${action.label} completed` : "Action dismissed"}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}

        {messages.some((msg) => msg.role === "assistant") && !isAsking && (
          <div className="zayn-followups">
            {activeFollowUps.map((action) => (
              <button
                key={`${action.mode}-${action.label}`}
                type="button"
                onClick={() => queueFollowUp(action.mode, action.text)}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={handleSend} className="zayn-composer">
        {selectedContext && (
          <div className="reader-context-chip">
            <div className="reader-context-chip-main">
              <span className="reader-context-chip-label">Selected passage</span>
              {selectedContext.page_start !== null && (
                <span className="reader-context-chip-page">
                  · p.{selectedContext.page_start === selectedContext.page_end
                    ? selectedContext.page_start
                    : `${selectedContext.page_start}–${selectedContext.page_end}`}
                </span>
              )}
              <span className="reader-context-chip-preview">
                {selectedContext.text.slice(0, 72)}{selectedContext.text.length > 72 ? "…" : ""}
              </span>
            </div>
            <button
              type="button"
              className="reader-context-chip-clear"
              aria-label="Clear selected passage"
              onClick={onClearSelection}
            >
              ×
            </button>
            <button
              type="button"
              className="reader-context-chip-action"
              onClick={() => setIsWeavingSelection(true)}
            >
              Weave
            </button>
          </div>
        )}
        <div className="zayn-composer-box">
          <textarea
            ref={inputRef}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void handleAsk(mode, question);
              }
            }}
            placeholder={selectedContext
              ? "Ask Zayn about the selected passage…"
              : "Ask Zayn about this document..."}
            disabled={isAsking}
            rows={3}
          />
          <button
            type="submit"
            className="zayn-send-btn"
            disabled={isAsking || !question.trim()}
            aria-label="Send to Zayn"
          >
            {isAsking ? "..." : "↑"}
          </button>
        </div>
        <div className="zayn-composer-hint">
          Shift+Enter for newline · Voice input runs through Companion
        </div>
      </form>
      {taskComposer && (
        <TaskComposerModal
          title={taskComposer.title}
          initial={taskComposer.initial}
          onClose={() => setTaskComposer(null)}
          onCreated={(task) => {
            if (taskComposer.sourceMessageId) {
              setCreatedTasksByMessage((current) => ({
                ...current,
                [taskComposer.sourceMessageId!]: task,
              }));
            }
          }}
          onSubmitTask={taskComposer.action ? async (payload) => {
            const actionType = taskComposer.action!.type;
            const nextPayload = {
              ...taskComposer.action!.payload,
              ...(actionType === "create_apple_reminder"
                ? {
                    title: payload.title,
                    notes: payload.description ?? "",
                    due_date: payload.due_date ?? payload.reminder_at ?? null,
                    list_name: (taskComposer.action!.payload.list_name as string | undefined) ?? undefined,
                    linked_zayn_task_id: taskComposer.action!.payload.linked_zayn_task_id,
                  }
                : payload),
            };
            const updated = await updateAction(taskComposer.action!.id, {
              title: payload.title,
              description: payload.description ?? "",
              payload: nextPayload,
            });
            const confirmed = await confirmAction(updated.action.id);
            setProposedActions((current) =>
              current.map((item) =>
                item.id === confirmed.action.id ? confirmed.action : item,
              ),
            );
            const task = (confirmed.result?.task ?? null) as LocalTask | null;
            if (task) return task;
            return {
              id: confirmed.action.id,
              title: confirmed.action.title,
              description: confirmed.action.description,
              kind: payload.kind ?? "task",
              status: "completed",
              priority: payload.priority ?? "normal",
              due_date: payload.due_date ?? null,
              reminder_at: payload.reminder_at ?? null,
              document_id: payload.document_id ?? null,
              conversation_id: payload.conversation_id ?? null,
              source_message_ids: payload.source_message_ids ?? [],
              tags: payload.tags ?? [],
              created_at: confirmed.action.created_at,
              updated_at: confirmed.action.updated_at,
              completed_at: confirmed.action.updated_at,
              metadata: {},
            };
          } : undefined}
        />
      )}
      {documentId && (weaveMessage || isWeavingSelection) && (
        <KnowledgeWeaveModal
          documentId={documentId}
          conversationId={activeConversationId}
          message={weaveMessage}
          selectedContext={selectedContext}
          onClose={() => {
            setWeaveMessage(null);
            setIsWeavingSelection(false);
          }}
        />
      )}
    </section>
  );
}
