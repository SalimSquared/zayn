// Ask mode — the Zayn assistant. A focused chat with the document, plus
// quick actions for explain / summarize / study-questions. Rendered inside
// the Workspace panel; a document is always selected here.

import { useState, useRef, useEffect } from "react";
import type { FormEvent } from "react";
import type {
  AssistantMode,
  AssistantStatusResponse,
  AssistantMessage,
} from "../types";
import { ApiError, getAssistantMessages } from "../api/client";
import { messageOf } from "../format";

interface AssistantPanelProps {
  documentId: string | null;
  activeSegmentId: string | null;
  status: AssistantStatusResponse | null;
  onAsk: (mode: AssistantMode, question?: string) => Promise<string>;
}

const MODE_OPTIONS: { id: AssistantMode; label: string; hint: string }[] = [
  { id: "ask", label: "Ask", hint: "Direct answers" },
  { id: "teach", label: "Teach", hint: "Map, terms, contrast" },
  { id: "drill", label: "Drill", hint: "Active recall" },
  { id: "source_check", label: "Source-check", hint: "Claim and evidence" },
  { id: "notes", label: "Notes", hint: "Structured markdown" },
  { id: "driving_lecture", label: "Driving lecture", hint: "Spoken explanation" },
];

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
  return MODE_OPTIONS.find((option) => option.id === mode)?.label ?? mode;
}

export function AssistantPanel({
  documentId,
  activeSegmentId,
  status,
  onAsk,
}: AssistantPanelProps) {
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<AssistantMode>("ask");
  const [thinkingIndex, setThinkingIndex] = useState(0);
  const [thinkingStartedAt, setThinkingStartedAt] = useState<number | null>(null);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Clear and reload chat history when switching documents.
  useEffect(() => {
    setQuestion("");
    setError(null);
    setMessages([]);
    if (documentId) {
      getAssistantMessages(documentId)
        .then(setMessages)
        .catch((err) => console.warn("Failed to load assistant history", err));
    }
  }, [documentId]);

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

  async function handleAsk(m: AssistantMode, q?: string) {
    if (!documentId || !status?.configured) return;
    if (m === "ask" && !q?.trim()) return;

    setIsAsking(true);
    setError(null);
    setErrorDetails(null);

    // Optimistic user message when the request carries a question.
    if (q?.trim()) {
      const optimistic: AssistantMessage = {
        id: "temp_" + Date.now(),
        document_id: documentId,
        role: "user",
        mode: m,
        content: q,
        active_segment_id: activeSegmentId,
        context_segment_ids: null,
        provider: null,
        model: null,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimistic]);
      setQuestion("");
    }

    try {
      await onAsk(m, q);
      // Reload to pick up the persisted user + assistant messages.
      const msgs = await getAssistantMessages(documentId);
      setMessages(msgs);
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiError) {
        setErrorDetails(JSON.stringify(err.detail, null, 2));
      }
    } finally {
      setIsAsking(false);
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
    setMode(nextMode);
    setQuestion(text);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  const latestAssistantMode =
    [...messages].reverse().find((msg) => msg.role === "assistant")?.mode ?? mode;
  const activeFollowUps = FOLLOW_UPS[latestAssistantMode as AssistantMode] ?? FOLLOW_UPS.ask;

  if (!status?.configured) {
    return (
      <section className="ws-card">
        <div className="ws-card-head">
          <span className="ws-card-title">Ask Zayn</span>
        </div>
        <div className="ws-card-body">
          <p className="ws-note">
            The assistant is not configured yet. Add an LLM provider and API
            key in Settings to ask Zayn about this document.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="ws-card">
      <div className="ws-card-head">
        <span className="ws-card-title">Ask Zayn</span>
      </div>
      <div className="ws-card-body">
        <div className="context-hint">
          {activeSegmentId
            ? "Anchored to the selected segment."
            : "No segment selected — using the document for context."}
        </div>

        <div className="chip-row">
          {MODE_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`btn btn-sm${mode === option.id ? " btn-accent" : ""}`}
              onClick={() => setMode(option.id)}
              disabled={isAsking}
              title={option.hint}
            >
              {option.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSend} className="ask-form">
          <textarea
            ref={inputRef}
            className="field field-textarea"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void handleAsk(mode, question);
              }
            }}
            placeholder="Ask Zayn, or dictate with Wispr Flow..."
            disabled={isAsking}
            rows={4}
          />
          <div className="context-hint">
            Tip: dictate into this box with Wispr Flow. Shift+Enter adds a new line.
          </div>

          <button
            type="submit"
            className="btn btn-accent btn-block"
            disabled={isAsking || !question.trim()}
          >
            {isAsking ? "Working..." : `Send to ${modeLabel(mode)}`}
          </button>
        </form>

        {error && (
          <div className="inline-error">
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

        <div className="chat-list">
          {messages.length === 0 && !isAsking && (
            <p className="list-empty">Ask a question to start studying.</p>
          )}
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
              <div className="bubble-body">{msg.content}</div>
              {msg.role === "assistant" &&
                msg.context_segment_ids &&
                msg.context_segment_ids.length > 0 && (
                  <div className="bubble-sources">
                    Used {msg.context_segment_ids.length} document segment
                    {msg.context_segment_ids.length === 1 ? "" : "s"}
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

        {messages.some((msg) => msg.role === "assistant") && !isAsking && (
          <div className="chip-row">
            {activeFollowUps.map((action) => (
              <button
                key={`${action.mode}-${action.label}`}
                type="button"
                className="btn btn-sm"
                onClick={() => queueFollowUp(action.mode, action.text)}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
