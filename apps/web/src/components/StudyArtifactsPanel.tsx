// Document artifacts — durable outputs created from Zayn conversations or
// generated directly from document context.

import { useState, useEffect } from "react";
import type { FormEvent } from "react";
import type { StudyArtifact, ArtifactType, ArtifactSourceMode } from "../types";
import {
  ApiError,
  listStudyArtifacts,
  generateStudyArtifact,
  deleteStudyArtifact,
  exportStudyArtifactMarkdown,
} from "../api/client";
import { messageOf } from "../format";

interface StudyArtifactsPanelProps {
  documentId: string | null;
  activeSegmentId: string | null;
}

const ARTIFACT_TYPES: { value: ArtifactType; label: string }[] = [
  { value: "note", label: "Note" },
  { value: "study_guide", label: "Study Guide" },
  { value: "summary", label: "Summary" },
  { value: "drill_set", label: "Drill Set" },
  { value: "flashcards", label: "Flashcards" },
  { value: "driving_lecture", label: "Lecture" },
  { value: "claim_map", label: "Claim Map" },
  { value: "concept_map", label: "Concept Map" },
  { value: "miss_list", label: "Miss List" },
  { value: "other", label: "Other" },
];

export function StudyArtifactsPanel({
  documentId,
  activeSegmentId,
}: StudyArtifactsPanelProps) {
  const [artifacts, setArtifacts] = useState<StudyArtifact[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);
  const [okMessage, setOkMessage] = useState<string | null>(null);

  const [type, setType] = useState<ArtifactType>("summary");
  const [filterType, setFilterType] = useState<ArtifactType | "all">("all");
  const [sourceMode, setSourceMode] =
    useState<ArtifactSourceMode>("current_context");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (documentId) {
      loadArtifacts();
    } else {
      setArtifacts([]);
    }
    setError(null);
    setOkMessage(null);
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

  async function handleGenerate(e: FormEvent) {
    e.preventDefault();
    if (!documentId) return;

    if (sourceMode === "search_query" && !query.trim()) {
      setError("A search query is required for this source mode.");
      return;
    }

    setIsGenerating(true);
    setError(null);
    setErrorDetails(null);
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
      if (err instanceof ApiError) {
        setErrorDetails(JSON.stringify(err.detail, null, 2));
      }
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
      const res = await exportStudyArtifactMarkdown(
        documentId,
        artifact.id,
        false,
      );
      await navigator.clipboard.writeText(res.markdown);
      setOkMessage("Markdown copied to clipboard.");
      setTimeout(() => setOkMessage(null), 3000);
    } catch (err) {
      setError("Failed to copy markdown: " + messageOf(err));
    }
  }

  return (
    <section className="ws-card">
      <div className="ws-card-head">
        <span className="ws-card-title">Document Artifacts</span>
      </div>
      <div className="ws-card-body">
        <p className="ws-note">
          Outputs Zayn creates from your conversations and document context.
        </p>
        <form onSubmit={handleGenerate} className="artifact-form">
          <div className="settings-grid">
            <label className="settings-field">
              <span className="field-label">Artifact</span>
              <select
                className="field"
                value={type}
                onChange={(e) => setType(e.target.value as ArtifactType)}
                disabled={isGenerating}
              >
                {ARTIFACT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="settings-field">
              <span className="field-label">Source</span>
              <select
                className="field"
                value={sourceMode}
                onChange={(e) =>
                  setSourceMode(e.target.value as ArtifactSourceMode)
                }
                disabled={isGenerating}
              >
                <option value="current_context">Current context</option>
                <option value="whole_document">Whole document (start)</option>
                <option value="selected_segment" disabled={!activeSegmentId}>
                  Selected segment
                </option>
                <option value="search_query">Search query…</option>
              </select>
            </label>
          </div>

          {sourceMode === "search_query" && (
            <input
              type="text"
              className="field"
              placeholder="Topic to search and generate from…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              disabled={isGenerating}
            />
          )}

          {sourceMode === "current_context" && activeSegmentId && (
            <p className="ws-note">
              Will use the selected segment's neighbourhood.
            </p>
          )}

          <button
            type="submit"
            className="btn btn-accent btn-block"
            disabled={
              isGenerating || (sourceMode === "search_query" && !query.trim())
            }
          >
            {isGenerating ? "Generating…" : "Generate artifact"}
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
        {okMessage && <div className="inline-ok">{okMessage}</div>}

        <div className="settings-field">
          <span className="field-label">Show</span>
          <select
            className="field"
            value={filterType}
            onChange={(event) => setFilterType(event.target.value as ArtifactType | "all")}
          >
            <option value="all">All artifacts</option>
            {ARTIFACT_TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="artifact-list">
          {artifacts.filter((art) => filterType === "all" || (art.type ?? art.artifact_type) === filterType).length === 0 ? (
            <p className="list-empty">No document artifacts yet.</p>
          ) : (
            artifacts
            .filter((art) => filterType === "all" || (art.type ?? art.artifact_type) === filterType)
            .map((art) => {
              const isExpanded = expandedId === art.id;
              const dateStr = new Date(art.created_at).toLocaleDateString();
              const artifactType = art.type ?? art.artifact_type;
              const content = art.content_markdown ?? art.content ?? "";
              return (
                <div key={art.id} className="artifact">
                  <button
                    type="button"
                    className="artifact-head"
                    onClick={() =>
                      setExpandedId(isExpanded ? null : art.id)
                    }
                  >
                    <span className="artifact-titles">
                      <span className="artifact-title">
                        {art.title || art.artifact_type}
                      </span>
                      <span className="artifact-sub">
                        {dateStr} · {artifactType.replace(/_/g, " ")}
                        {art.obsidian_path ? " · synced" : " · local"}
                      </span>
                    </span>
                    <span className="artifact-caret" aria-hidden="true">
                      {isExpanded ? "▾" : "▸"}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="artifact-body">
                      <div className="artifact-content">{content}</div>
                      {art.obsidian_path && (
                        <div className="ws-note">Obsidian: {art.obsidian_path}</div>
                      )}
                      <div className="artifact-actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleCopy(art)}
                        >
                          Copy Markdown
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-sm"
                          onClick={() => handleDelete(art.id)}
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
