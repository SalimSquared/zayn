import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type {
  ConversationMessage,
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
  { value: "knowledge_concepts", label: "Knowledge Concepts" },
  { value: "knowledge_claims", label: "Knowledge Claims" },
  { value: "knowledge_questions", label: "Knowledge Questions" },
  { value: "knowledge_bridges", label: "Knowledge Bridges" },
];

export function KnowledgeWeaveModal({
  documentId,
  conversationId,
  message,
  selectedContext,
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
  const [result, setResult] = useState<string | null>(null);

  async function generatePreview() {
    setIsLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await previewKnowledgeWeave({
        document_id: documentId,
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
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsLoading(false);
    }
  }

  async function apply(mode: "create_note" | "create_note_and_update_maps" | "queue_only") {
    if (!preview) return;
    setIsApplying(true);
    setError(null);
    try {
      const response = await applyKnowledgeWeave(preview.plan_id, mode);
      if (response.queued) {
        setResult("Added to Weaving Queue.");
      } else {
        const created = response.created_files[0] ?? "note";
        setResult(`Created ${created}`);
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsApplying(false);
    }
  }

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
          {result && <div className="inline-success">{result}</div>}

          <div className="weave-actions">
            <button type="button" className="btn btn-accent" onClick={generatePreview} disabled={isLoading}>
              {isLoading ? "Generating preview..." : "Generate Note Preview"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          </div>

          {preview && (
            <section className="weave-preview">
              <div className="weave-preview-head">
                <div>
                  <div className="weave-kicker">{preview.note_type} · {preview.confidence}</div>
                  <h3>{preview.title}</h3>
                  <p>{preview.destination_path}</p>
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
              {preview.existing_links_used.length > 0 && (
                <div className="weave-link-list">
                  <strong>Existing links</strong>
                  {preview.existing_links_used.map((link) => (
                    <span key={link.path}>[[{link.title}]]</span>
                  ))}
                </div>
              )}
              {preview.new_link_suggestions.length > 0 && (
                <div className="weave-link-list">
                  <strong>Suggested notes</strong>
                  {preview.new_link_suggestions.map((link) => (
                    <span key={link.title}>{link.title}</span>
                  ))}
                </div>
              )}
              <div className="weave-markdown-preview">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{preview.markdown}</ReactMarkdown>
              </div>
              <div className="weave-actions">
                <button type="button" className="btn btn-accent" onClick={() => apply("create_note")} disabled={isApplying || !preview.validation.ok}>
                  Create Note
                </button>
                <button type="button" className="btn" onClick={() => apply("create_note_and_update_maps")} disabled={isApplying || !preview.validation.ok}>
                  Create + Update Maps
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => apply("queue_only")} disabled={isApplying}>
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
