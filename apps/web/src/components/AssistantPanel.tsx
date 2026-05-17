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

export function AssistantPanel({
  documentId,
  activeSegmentId,
  status,
  onAsk,
}: AssistantPanelProps) {
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<AssistantMode>("ask");
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);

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
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setMode("explain");
              handleAsk("explain");
            }}
            disabled={isAsking}
          >
            Explain {activeSegmentId ? "selected" : "start"}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setMode("summarize");
              handleAsk("summarize");
            }}
            disabled={isAsking}
          >
            Summarize
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setMode("study_questions");
              handleAsk("study_questions");
            }}
            disabled={isAsking}
          >
            Study questions
          </button>
        </div>

        <form onSubmit={handleSend} className="ask-form">
          <select
            className="field"
            value={mode}
            onChange={(e) => setMode(e.target.value as AssistantMode)}
            disabled={isAsking}
          >
            <option value="ask">Ask a question</option>
            <option value="explain">Explain passage</option>
            <option value="summarize">Summarize section</option>
            <option value="study_questions">Study questions</option>
          </select>

          {mode === "ask" && (
            <textarea
              className="field field-textarea"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question about the document…"
              disabled={isAsking}
            />
          )}

          <button
            type="submit"
            className="btn btn-accent btn-block"
            disabled={isAsking || (mode === "ask" && !question.trim())}
          >
            {isAsking ? "Asking…" : "Send"}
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
                {msg.mode !== "ask" && msg.role === "user" && (
                  <span className="bubble-mode"> · {msg.mode}</span>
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
                {mode === "ask"
                  ? "Searching document context…"
                  : "Thinking…"}
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>
      </div>
    </section>
  );
}
