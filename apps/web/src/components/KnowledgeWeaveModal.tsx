import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type {
  ConversationMessage,
  KnowledgeLinkResolution,
  KnowledgeMissingNotePlan,
  KnowledgeWeaveApplyMode,
  KnowledgeWeaveDestinationHint,
  KnowledgeWeaveNoteType,
  KnowledgeWeavePreviewResponse,
  ReaderSelection,
} from "../types";
import {
  applyKnowledgeWeave,
  previewKnowledgeWeave,
} from "../api/client";
import { messageOf } from "../format";

interface KnowledgeWeaveModalProps {
  documentId: string;
  conversationId: string | null;
  message: ConversationMessage | null;
  selectedContext?: ReaderSelection | null;
  projectId?: string | null;
  activeDocumentId?: string | null;
  onClose: () => void;
}

const NOTE_TYPES: Array<{ value: KnowledgeWeaveNoteType; label: string }> = [
  { value: "auto", label: "Auto" },
  { value: "source_glossary", label: "Source glossary" },
  { value: "concept_note", label: "Concept" },
  { value: "claim_note", label: "Claim" },
  { value: "question_note", label: "Question" },
  { value: "bridge_note", label: "Bridge" },
  { value: "highlight_note", label: "Highlight" },
  { value: "conversation_distillation", label: "Conversation distillation" },
];

const DESTINATIONS: Array<{ value: KnowledgeWeaveDestinationHint; label: string }> = [
  { value: "auto", label: "Auto" },
  { value: "document_notes", label: "Document Notes" },
  { value: "document_glossary", label: "Document Glossary" },
  { value: "project_source_note", label: "Project Source Note" },
  { value: "project_source_glossary", label: "Project Source Glossary" },
  { value: "project_synthesis", label: "Project Synthesis" },
  { value: "project_question", label: "Project Question" },
  { value: "project_output", label: "Project Output" },
  { value: "universal_knowledge", label: "Universal Knowledge" },
  { value: "knowledge_concepts", label: "Knowledge Concepts" },
  { value: "knowledge_claims", label: "Knowledge Claims" },
  { value: "knowledge_questions", label: "Knowledge Questions" },
  { value: "knowledge_bridges", label: "Knowledge Bridges" },
];

function linkActionLabel(action: KnowledgeLinkResolution["recommended_action"]): string {
  switch (action) {
    case "use_existing": return "✓ exists";
    case "create_seed_note": return "seed";
    case "queue": return "queue";
    case "leave_unresolved": return "unresolved";
    case "reject": return "skip";
    default: return action;
  }
}

function scopeBadge(scope: string): string {
  return scope === "global" ? "global" : scope === "document" ? "doc" : "";
}

export function KnowledgeWeaveModal({
  documentId,
  conversationId,
  message,
  selectedContext,
  projectId = null,
  activeDocumentId = null,
  onClose,
}: KnowledgeWeaveModalProps) {
  const [userNote, setUserNote] = useState("");
  const [noteType, setNoteType] = useState<KnowledgeWeaveNoteType>("auto");
  const [destination, setDestination] = useState<KnowledgeWeaveDestinationHint>("auto");
  const [includeCandidates, setIncludeCandidates] = useState(true);
  const [allowSuggestions, setAllowSuggestions] = useState(true);
  const [preview, setPreview] = useState<KnowledgeWeavePreviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const [appliedFiles, setAppliedFiles] = useState<string[]>([]);
  const [appliedSeedNotes, setAppliedSeedNotes] = useState<string[]>([]);
  const [alreadyApplied, setAlreadyApplied] = useState(false);

  // User choices for missing link actions: title → action override
  const [linkActions, setLinkActions] = useState<Record<string, string>>({});

  async function generatePreview() {
    setIsLoading(true);
    setError(null);
    setApplied(false);
    setAppliedFiles([]);
    setAppliedSeedNotes([]);
    setAlreadyApplied(false);
    setLinkActions({});
    try {
      const response = await previewKnowledgeWeave({
        project_id: projectId,
        active_document_id: activeDocumentId,
        document_id: documentId || activeDocumentId || null,
        conversation_id: conversationId,
        message_id: message?.id ?? null,
        selected_context: selectedContext ?? null,
        user_note: userNote,
        note_type_hint: noteType,
        destination_hint: destination,
        include_vault_candidates: includeCandidates,
        allow_new_link_suggestions: allowSuggestions,
      });
      setPreview(response);
      // Pre-populate link actions from resolver recommendations
      const defaultActions: Record<string, string> = {};
      for (const plan of (response.missing_note_plans ?? [])) {
        defaultActions[plan.title] = plan.note_type === "term" ? "create_seed_note" : "queue";
      }
      setLinkActions(defaultActions);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsLoading(false);
    }
  }

  async function applyNote(mode: KnowledgeWeaveApplyMode) {
    if (!preview || isApplying || applied) return;
    setIsApplying(true);
    setError(null);
    try {
      const response = await applyKnowledgeWeave(preview.plan_id, mode, {
        missingLinkActions: linkActions,
      });
      if (response.already_applied) {
        setAlreadyApplied(true);
        setApplied(true);
        setAppliedFiles(response.created_files ?? []);
      } else if (response.queued) {
        setApplied(true);
        setAppliedFiles([]);
      } else {
        setApplied(true);
        setAppliedFiles([...( response.created_files ?? []), ...(response.updated_files ?? [])]);
        setAppliedSeedNotes(response.created_seed_notes ?? []);
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsApplying(false);
    }
  }

  const missingLinks = (preview?.resolved_links ?? []).filter(
    (l) => !l.exists && l.recommended_action !== "reject",
  );
  const existingLinks = (preview?.resolved_links ?? []).filter((l) => l.exists);
  const missingPlans = preview?.missing_note_plans ?? [];

  return (
    <div className="modal-scrim weave-scrim" onClick={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div className="modal weave-modal" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <h2 className="modal-title">Distill to Obsidian</h2>
            <p className="weave-subtitle">Turn this reading conversation into a clean, connected note.</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="modal-body weave-body">
          <section className="weave-source-card">
            <div className="weave-kicker">Source</div>
            <strong>{message ? "Zayn response" : "Selected passage"}</strong>
            {selectedContext && (
              <p>{selectedContext.source_label}: {selectedContext.text.slice(0, 180)}{selectedContext.text.length > 180 ? "…" : ""}</p>
            )}
            {message && <p>{message.content.slice(0, 220)}{message.content.length > 220 ? "…" : ""}</p>}
          </section>

          <div className="weave-controls">
            <label className="settings-field">
              <span className="field-label">Your note or instruction</span>
              <textarea
                className="field weave-textarea"
                value={userNote}
                placeholder="Add your own thought, correction, or what this note should become..."
                onChange={(event) => setUserNote(event.target.value)}
              />
            </label>
            <div className="settings-grid">
              <label className="settings-field">
                <span className="field-label">Note type</span>
                <select className="field" value={noteType} onChange={(event) => setNoteType(event.target.value as KnowledgeWeaveNoteType)}>
                  {NOTE_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </label>
              <label className="settings-field">
                <span className="field-label">Destination</span>
                <select className="field" value={destination} onChange={(event) => setDestination(event.target.value as KnowledgeWeaveDestinationHint)}>
                  {DESTINATIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </label>
            </div>
            <label className="checkbox-line">
              <input type="checkbox" checked={includeCandidates} onChange={(event) => setIncludeCandidates(event.target.checked)} />
              <span>Include existing Obsidian connections</span>
            </label>
            <label className="checkbox-line">
              <input type="checkbox" checked={allowSuggestions} onChange={(event) => setAllowSuggestions(event.target.checked)} />
              <span>Allow suggested future notes</span>
            </label>
          </div>

          {error && <div className="inline-error">{error}</div>}

          {/* Success state */}
          {applied && (
            <div className="weave-success-state">
              <div className="weave-success-header">
                {alreadyApplied ? "⚠ Already applied" : "✓ Note created"}
              </div>
              {alreadyApplied && <p className="weave-success-note">This plan was already applied. No duplicate was created.</p>}
              {appliedFiles.length > 0 && (
                <div className="weave-created-files">
                  {appliedFiles.map((f) => (
                    <div key={f} className="weave-file-path">{f.split("/").slice(-2).join("/")}</div>
                  ))}
                </div>
              )}
              {appliedSeedNotes.length > 0 && (
                <div className="weave-seed-notes">
                  <strong>Seed notes created:</strong>
                  {appliedSeedNotes.map((f) => (
                    <div key={f} className="weave-file-path">{f.split("/").slice(-2).join("/")}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="weave-actions">
            <button type="button" className="btn btn-accent" onClick={generatePreview} disabled={isLoading || applied}>
              {isLoading ? "Generating preview…" : "Generate Note Preview"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {applied ? "Close" : "Cancel"}
            </button>
          </div>

          {preview && !applied && (
            <section className="weave-preview">
              <div className="weave-preview-head">
                <div>
                  <div className="weave-kicker">{preview.note_type} · {preview.confidence}</div>
                  <h3>{preview.title}</h3>
                  <p className="weave-dest-path">{preview.destination_path}</p>
                </div>
                <span className={preview.validation.ok ? "status-pill ok" : "status-pill danger"}>
                  {preview.validation.ok ? "Valid" : "Needs review"}
                </span>
              </div>

              {[...preview.warnings, ...preview.validation.errors].length > 0 && (
                <div className="weave-warning-list">
                  {[...preview.warnings, ...preview.validation.errors].map((warning) => (
                    <div key={warning}>{warning}</div>
                  ))}
                </div>
              )}

              {/* Existing links */}
              {existingLinks.length > 0 && (
                <div className="weave-link-section">
                  <strong>Existing links ({existingLinks.length})</strong>
                  <div className="weave-link-chips">
                    {existingLinks.map((link) => (
                      <span key={link.raw_link} className="weave-link-chip weave-link-exists" title={link.existing_path}>
                        [[{link.canonical_title || link.raw_link}]]
                        {link.exists_via_alias && <em> (alias)</em>}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Missing links — show checkboxes for seed creation */}
              {missingLinks.length > 0 && (
                <div className="weave-link-section">
                  <strong>Missing links</strong>
                  <div className="weave-missing-links">
                    {missingLinks.map((link) => {
                      const action = linkActions[link.canonical_title] ?? link.recommended_action;
                      return (
                        <div key={link.raw_link} className="weave-missing-link-row">
                          <label className="checkbox-line">
                            <input
                              type="checkbox"
                              checked={action === "create_seed_note"}
                              onChange={(e) => setLinkActions((prev) => ({
                                ...prev,
                                [link.canonical_title]: e.target.checked ? "create_seed_note" : "leave_unresolved",
                              }))}
                            />
                            <span>
                              <strong>[[{link.canonical_title || link.raw_link}]]</strong>
                              {" "}<span className="weave-badge">{link.likely_type}</span>
                              {" "}<span className="weave-badge weave-badge-scope">{scopeBadge(link.scope)}</span>
                              {" "}<span className="weave-badge-action">{linkActionLabel(link.recommended_action)}</span>
                            </span>
                          </label>
                          {link.suggested_path && <div className="weave-suggested-path">{link.suggested_path}</div>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Missing note plans from DeepSeek */}
              {missingPlans.length > 0 && missingLinks.length === 0 && (
                <div className="weave-link-section">
                  <strong>Suggested universal notes</strong>
                  <div className="weave-missing-links">
                    {missingPlans.map((plan: KnowledgeMissingNotePlan) => {
                      const action = linkActions[plan.title] ?? (plan.note_type === "term" ? "create_seed_note" : "queue");
                      return (
                        <div key={plan.title} className="weave-missing-link-row">
                          <label className="checkbox-line">
                            <input
                              type="checkbox"
                              checked={action === "create_seed_note"}
                              onChange={(e) => setLinkActions((prev) => ({
                                ...prev,
                                [plan.title]: e.target.checked ? "create_seed_note" : "queue",
                              }))}
                            />
                            <span>
                              <strong>{plan.title}</strong>
                              {" "}<span className="weave-badge">{plan.note_type}</span>
                              {" "}<span className="weave-badge weave-badge-scope">{plan.scope}</span>
                            </span>
                          </label>
                          {plan.path && <div className="weave-suggested-path">{plan.path}</div>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="weave-markdown-preview">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{preview.markdown}</ReactMarkdown>
              </div>

              <div className="weave-actions">
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={() => void applyNote("create_note")}
                  disabled={isApplying || applied || !preview.validation.ok}
                >
                  {isApplying ? "Creating…" : "Create Note"}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => void applyNote("create_note_and_update_maps")}
                  disabled={isApplying || applied || !preview.validation.ok}
                >
                  Create + Update Managed Links
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => void applyNote("queue_only")}
                  disabled={isApplying || applied}
                >
                  Add to Weaving Queue
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
