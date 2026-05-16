import { useState, useEffect } from "react";
import type { StudyArtifact, ArtifactType, ArtifactSourceMode } from "../types";
import { 
  listStudyArtifacts, 
  generateStudyArtifact, 
  deleteStudyArtifact, 
  exportStudyArtifactMarkdown 
} from "../api/client";
import { messageOf } from "../format";

interface StudyArtifactsPanelProps {
  documentSelected: boolean;
  documentId: string | null;
  activeSegmentId: string | null;
}

const ARTIFACT_TYPES: { value: ArtifactType; label: string }[] = [
  { value: "study_guide", label: "Study Guide" },
  { value: "summary", label: "Summary" },
  { value: "review_questions", label: "Review Questions" },
  { value: "flashcards", label: "Flashcards" },
  { value: "key_terms", label: "Key Terms" },
  { value: "checklist", label: "Study Checklist" },
];

export function StudyArtifactsPanel({
  documentSelected,
  documentId,
  activeSegmentId,
}: StudyArtifactsPanelProps) {
  const [artifacts, setArtifacts] = useState<StudyArtifact[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [type, setType] = useState<ArtifactType>("summary");
  const [sourceMode, setSourceMode] = useState<ArtifactSourceMode>("current_context");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (documentId) {
      loadArtifacts();
    } else {
      setArtifacts([]);
    }
    setError(null);
    setExpandedId(null);
  }, [documentId]);

  async function loadArtifacts() {
    if (!documentId) return;
    try {
      const list = await listStudyArtifacts(documentId);
      setArtifacts(list);
    } catch (err) {
      console.warn("Failed to load artifacts", err);
    }
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!documentId) return;

    if (sourceMode === "search_query" && !query.trim()) {
      setError("A search query is required for this source mode.");
      return;
    }

    setIsGenerating(true);
    setError(null);

    try {
      const newArtifact = await generateStudyArtifact(documentId, {
        artifact_type: type,
        source_mode: sourceMode,
        active_segment_id: activeSegmentId,
        query: sourceMode === "search_query" ? query : null,
      });
      setArtifacts([newArtifact, ...artifacts]);
      setExpandedId(newArtifact.id);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleDelete(artifactId: string) {
    if (!documentId) return;
    try {
      await deleteStudyArtifact(documentId, artifactId);
      setArtifacts(artifacts.filter((a) => a.id !== artifactId));
      if (expandedId === artifactId) setExpandedId(null);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleCopy(artifact: StudyArtifact) {
    if (!documentId) return;
    try {
      const res = await exportStudyArtifactMarkdown(documentId, artifact.id, false);
      await navigator.clipboard.writeText(res.markdown);
      alert("Markdown copied to clipboard!");
    } catch (err) {
      setError("Failed to copy markdown: " + messageOf(err));
    }
  }

  if (!documentSelected) return null;

  return (
    <section className="panel-card artifacts-panel">
      <div className="card-head">
        <h3 className="card-title">Study Artifacts</h3>
      </div>
      <div className="card-body">
        <form onSubmit={handleGenerate} style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "16px" }}>
          
          <div style={{ display: "flex", gap: "8px" }}>
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: "0.75rem", color: "#666", display: "block", marginBottom: "4px" }}>Artifact Type</label>
              <select 
                value={type} 
                onChange={(e) => setType(e.target.value as ArtifactType)}
                className="parser-select"
                disabled={isGenerating}
                style={{ width: "100%" }}
              >
                {ARTIFACT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            
            <div style={{ flex: 1 }}>
              <label style={{ fontSize: "0.75rem", color: "#666", display: "block", marginBottom: "4px" }}>Source Context</label>
              <select 
                value={sourceMode} 
                onChange={(e) => setSourceMode(e.target.value as ArtifactSourceMode)}
                className="parser-select"
                disabled={isGenerating}
                style={{ width: "100%" }}
              >
                <option value="current_context">Current context</option>
                <option value="whole_document">Whole document (start)</option>
                <option value="selected_segment" disabled={!activeSegmentId}>Selected segment</option>
                <option value="search_query">Search query...</option>
              </select>
            </div>
          </div>

          {sourceMode === "search_query" && (
            <input
              type="text"
              placeholder="Topic to search and generate from..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="parser-select"
              disabled={isGenerating}
              style={{ padding: "6px" }}
            />
          )}

          {sourceMode === "current_context" && activeSegmentId && (
            <div style={{ fontSize: "0.75rem", color: "#888", fontStyle: "italic" }}>
              Will use selected segment neighborhood.
            </div>
          )}

          <button 
            type="submit" 
            className="apply-btn" 
            disabled={isGenerating || (sourceMode === "search_query" && !query.trim())}
          >
            {isGenerating ? "Generating..." : "Generate Artifact"}
          </button>
        </form>

        {error && (
          <div style={{ marginBottom: "12px", color: "#d9534f", fontSize: "0.85rem", padding: "8px", backgroundColor: "#fdf0ef", borderRadius: "4px" }}>
            {error}
          </div>
        )}

        <div className="artifacts-list" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {artifacts.length === 0 ? (
            <div style={{ color: "#999", fontSize: "0.85rem", fontStyle: "italic", textAlign: "center" }}>
              No study artifacts saved yet.
            </div>
          ) : (
            artifacts.map(art => {
              const isExpanded = expandedId === art.id;
              const dateStr = new Date(art.created_at).toLocaleDateString();
              
              return (
                <div key={art.id} style={{ border: "1px solid #eaeaea", borderRadius: "4px", overflow: "hidden" }}>
                  <div 
                    style={{ padding: "8px 12px", backgroundColor: "#f9f9f9", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center" }}
                    onClick={() => setExpandedId(isExpanded ? null : art.id)}
                  >
                    <div>
                      <div style={{ fontWeight: "bold", fontSize: "0.85rem", color: "#333" }}>{art.title || art.artifact_type}</div>
                      <div style={{ fontSize: "0.75rem", color: "#888" }}>{dateStr} · {art.artifact_type.replace('_', ' ')}</div>
                    </div>
                    <div>{isExpanded ? "▼" : "▶"}</div>
                  </div>
                  
                  {isExpanded && (
                    <div style={{ padding: "12px", fontSize: "0.85rem", borderTop: "1px solid #eaeaea", backgroundColor: "#fff" }}>
                      <div style={{ whiteSpace: "pre-wrap", maxHeight: "300px", overflowY: "auto", marginBottom: "12px" }}>
                        {art.content}
                      </div>
                      
                      <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", borderTop: "1px solid #eaeaea", paddingTop: "8px" }}>
                        <button
                          type="button"
                          onClick={() => handleCopy(art)}
                          style={{ background: "none", border: "1px solid #ccc", borderRadius: "4px", padding: "4px 8px", fontSize: "0.75rem", cursor: "pointer", color: "#555" }}
                        >
                          Copy Markdown
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(art.id)}
                          style={{ background: "none", border: "none", color: "#d9534f", fontSize: "0.75rem", cursor: "pointer" }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}