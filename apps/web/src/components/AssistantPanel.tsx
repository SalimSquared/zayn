import { useState, useRef, useEffect } from "react";
import type { AssistantMode, AssistantStatusResponse, AssistantMessage } from "../types";
import { getAssistantMessages } from "../api/client";
import { messageOf } from "../format";

interface AssistantPanelProps {
  documentSelected: boolean;
  documentId: string | null;
  activeSegmentId: string | null;
  status: AssistantStatusResponse | null;
  onAsk: (mode: AssistantMode, question?: string) => Promise<string>;
}

export function AssistantPanel({
  documentSelected,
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
  
  const endRef = useRef<HTMLDivElement>(null);

  // Clear when switching documents and load history
  useEffect(() => {
    setQuestion("");
    setError(null);
    setMessages([]);
    
    if (documentId) {
      getAssistantMessages(documentId)
        .then(setMessages)
        .catch(err => console.warn("Failed to load assistant history", err));
    }
  }, [documentId]);

  async function handleAsk(m: AssistantMode, q?: string) {
    if (!documentId || !status?.configured) return;
    
    // Require question only for "ask"
    if (m === "ask" && !q?.trim()) return;

    setIsAsking(true);
    setError(null);
    
    // Optimistic user message if it's a question
    if (q?.trim()) {
      const optimisticMsg: AssistantMessage = {
        id: "temp_" + Date.now(),
        document_id: documentId,
        role: "user",
        mode: m,
        content: q,
        active_segment_id: activeSegmentId,
        context_segment_ids: null,
        provider: null,
        model: null,
        created_at: new Date().toISOString()
      };
      setMessages(prev => [...prev, optimisticMsg]);
      setQuestion(""); // clear input
    }
    
    try {
      await onAsk(m, q);
      // Reload history to get the saved user and assistant messages
      const msgs = await getAssistantMessages(documentId);
      setMessages(msgs);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsAsking(false);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
    }
  }

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    handleAsk(mode, question);
  }

  if (!documentSelected) return null;

  return (
    <section className="panel-card assistant-panel">
      <div className="card-head">
        <h3 className="card-title">Ask Zayn</h3>
      </div>
      <div className="card-body">
        {!status?.configured ? (
          <p className="settings-note">
            Assistant is not configured. Set ZAYN_LLM_API_KEY in the backend environment.
          </p>
        ) : (
          <div className="assistant-container">
            <div className="assistant-context-hint" style={{ fontSize: "0.75rem", color: "#666", marginBottom: "8px" }}>
              {activeSegmentId ? "Using selected segment as context" : "No segment selected — using document context"}
            </div>
            
            <div className="assistant-quick-actions" style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "12px" }}>
              <button 
                type="button" 
                className="upload-btn" 
                style={{ padding: "4px 8px", fontSize: "0.75rem", flex: 1 }}
                onClick={() => { setMode("explain"); handleAsk("explain"); }}
                disabled={isAsking}
              >
                Explain {activeSegmentId ? "selected" : "start"}
              </button>
              <button 
                type="button" 
                className="upload-btn" 
                style={{ padding: "4px 8px", fontSize: "0.75rem", flex: 1 }}
                onClick={() => { setMode("summarize"); handleAsk("summarize"); }}
                disabled={isAsking}
              >
                Summarize
              </button>
              <button 
                type="button" 
                className="upload-btn" 
                style={{ padding: "4px 8px", fontSize: "0.75rem", flex: 1 }}
                onClick={() => { setMode("study_questions"); handleAsk("study_questions"); }}
                disabled={isAsking}
              >
                Make study questions
              </button>
            </div>

            <form onSubmit={handleSend} className="assistant-form" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <select 
                value={mode} 
                onChange={(e) => setMode(e.target.value as AssistantMode)}
                className="parser-select"
                disabled={isAsking}
              >
                <option value="ask">Ask a question</option>
                <option value="explain">Explain passage</option>
                <option value="summarize">Summarize section</option>
                <option value="study_questions">Study questions</option>
              </select>
              
              {mode === "ask" && (
                <textarea 
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask a question about the document..."
                  className="parser-select"
                  style={{ minHeight: "60px", resize: "vertical", fontFamily: "inherit", padding: "8px" }}
                  disabled={isAsking}
                />
              )}
              
              <button 
                type="submit" 
                className="apply-btn" 
                disabled={isAsking || (mode === "ask" && !question.trim())}
              >
                {isAsking ? "Asking..." : "Send"}
              </button>
            </form>

            {error && (
              <div style={{ marginTop: "12px", color: "#d9534f", fontSize: "0.85rem", padding: "8px", backgroundColor: "#fdf0ef", borderRadius: "4px" }}>
                {error}
              </div>
            )}

            <div className="assistant-history" style={{ marginTop: "16px", display: "flex", flexDirection: "column", gap: "12px" }}>
              {messages.length === 0 && !isAsking && (
                <div style={{ color: "#999", fontSize: "0.85rem", fontStyle: "italic", textAlign: "center", padding: "16px 0" }}>
                  Ask a question to start studying.
                </div>
              )}
              {messages.map((msg) => (
                <div 
                  key={msg.id} 
                  style={{ 
                    padding: "12px", 
                    borderRadius: "6px", 
                    fontSize: "0.9rem", 
                    lineHeight: "1.5",
                    backgroundColor: msg.role === "user" ? "#e6f0ff" : "#f5f5f5",
                    alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
                    maxWidth: "95%"
                  }}
                >
                  <div style={{ fontWeight: "bold", marginBottom: "4px", fontSize: "0.8rem", color: "#555" }}>
                    {msg.role === "user" ? "You" : "Zayn"} 
                    {msg.mode !== "ask" && msg.role === "user" && <span style={{fontWeight: "normal", opacity: 0.7}}> ({msg.mode})</span>}
                  </div>
                  <div style={{ whiteSpace: "pre-wrap" }}>{msg.content}</div>
                  {msg.role === "assistant" && msg.context_segment_ids && msg.context_segment_ids.length > 0 && (
                    <div style={{ marginTop: "6px", fontSize: "0.75rem", color: "#888", fontStyle: "italic" }}>
                      Used {msg.context_segment_ids.length} document segment{msg.context_segment_ids.length === 1 ? "" : "s"}
                    </div>
                  )}
                </div>
              ))}
              {isAsking && (
                <div style={{ padding: "12px", borderRadius: "6px", fontSize: "0.9rem", backgroundColor: "#f5f5f5", alignSelf: "flex-start" }}>
                  <div style={{ fontWeight: "bold", marginBottom: "4px", fontSize: "0.8rem", color: "#555" }}>Zayn</div>
                  <div style={{ fontStyle: "italic", color: "#888" }}>
                    {mode === "ask" ? "Searching document context..." : "Thinking..."}
                  </div>
                </div>
              )}
            </div>
            <div ref={endRef} />
          </div>
        )}
      </div>
    </section>
  );
}