import { useState, useRef, useEffect } from "react";
import type { AssistantMode, AssistantStatusResponse } from "../types";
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
  const [response, setResponse] = useState<string | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const endRef = useRef<HTMLDivElement>(null);

  // Clear when switching documents
  useEffect(() => {
    setResponse(null);
    setQuestion("");
    setError(null);
  }, [documentId]);

  async function handleAsk(m: AssistantMode, q?: string) {
    if (!documentId || !status?.configured) return;
    
    // Require question only for "ask"
    if (m === "ask" && !q?.trim()) return;

    setIsAsking(true);
    setError(null);
    setResponse(null);
    try {
      const answer = await onAsk(m, q);
      setResponse(answer);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsAsking(false);
      endRef.current?.scrollIntoView({ behavior: "smooth" });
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

            {response && (
              <div className="assistant-response" style={{ marginTop: "16px", padding: "12px", backgroundColor: "#f5f5f5", borderRadius: "6px", fontSize: "0.9rem", lineHeight: "1.5" }}>
                <div style={{ fontWeight: "bold", marginBottom: "8px" }}>Zayn says:</div>
                <div style={{ whiteSpace: "pre-wrap" }}>{response}</div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>
    </section>
  );
}