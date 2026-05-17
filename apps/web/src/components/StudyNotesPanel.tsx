// Document notes and highlights. Notes are saved as Zayn artifacts so they
// belong to the document workspace and can mirror into Obsidian.

import { useState, useEffect } from "react";
import type { FormEvent } from "react";
import type { Highlight, StudyArtifact } from "../types";
import {
  getHighlights,
  createHighlight,
  deleteHighlight,
  createArtifactFromConversation,
  deleteStudyArtifact,
  exportStudyArtifactMarkdown,
  exportHighlightsMarkdown,
  listStudyArtifacts,
} from "../api/client";
import { messageOf } from "../format";

interface StudyNotesPanelProps {
  documentId: string | null;
  activeSegmentId: string | null;
  highlights: Highlight[];
  onHighlightsChange: (highlights: Highlight[]) => void;
}

export function StudyNotesPanel({
  documentId,
  activeSegmentId,
  highlights,
  onHighlightsChange,
}: StudyNotesPanelProps) {
  const [notes, setNotes] = useState<StudyArtifact[]>([]);
  const [newNoteContent, setNewNoteContent] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMessage, setOkMessage] = useState<string | null>(null);

  useEffect(() => {
    setNewNoteContent("");
    setError(null);
    setOkMessage(null);
    if (documentId) {
      listStudyArtifacts(documentId)
        .then((items) =>
          setNotes(items.filter((item) => (item.type ?? item.artifact_type) === "note")),
        )
        .catch((err) => console.warn("Failed to load notes", err));
      getHighlights(documentId)
        .then(onHighlightsChange)
        .catch((err) => console.warn("Failed to load highlights", err));
    } else {
      setNotes([]);
      onHighlightsChange([]);
    }
  }, [documentId]);

  async function handleSaveNote(e: FormEvent) {
    e.preventDefault();
    if (!documentId || !newNoteContent.trim()) return;

    setIsSaving(true);
    setError(null);
    try {
      const result = await createArtifactFromConversation(documentId, {
        type: "note",
        title: newNoteContent.split("\n").find(Boolean)?.slice(0, 70) ?? "Note",
        content_markdown: newNoteContent,
        source_message_ids: [],
        metadata: {
          source: "manual_note",
          active_segment_id: activeSegmentId,
        },
      });
      setNotes([result.artifact, ...notes]);
      setNewNoteContent("");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteNote(noteId: string) {
    if (!documentId) return;
    try {
      await deleteStudyArtifact(documentId, noteId);
      setNotes(notes.filter((n) => n.id !== noteId));
    } catch (err) {
      console.warn("Failed to delete note", err);
    }
  }

  async function handleToggleHighlight() {
    if (!documentId || !activeSegmentId) return;

    const existing = highlights.find((h) => h.segment_id === activeSegmentId);
    try {
      if (existing) {
        await deleteHighlight(documentId, existing.id);
        onHighlightsChange(highlights.filter((h) => h.id !== existing.id));
      } else {
        const highlight = await createHighlight(documentId, {
          segment_id: activeSegmentId,
          color: "gold",
        });
        onHighlightsChange([...highlights, highlight]);
      }
    } catch (err) {
      setError("Failed to toggle highlight: " + messageOf(err));
    }
  }

  function flashOk(message: string) {
    setOkMessage(message);
    setTimeout(() => setOkMessage(null), 3000);
  }

  async function handleExportNotes() {
    if (!documentId) return;
    try {
      const markdown = notes
        .map((note) => `# ${note.title ?? "Note"}\n\n${note.content_markdown ?? note.content ?? ""}`)
        .join("\n\n---\n\n");
      await navigator.clipboard.writeText(markdown);
      flashOk("Notes copied to clipboard.");
    } catch (err) {
      setError("Failed to copy notes: " + messageOf(err));
    }
  }

  async function handleExportHighlights() {
    if (!documentId) return;
    try {
      const res = await exportHighlightsMarkdown(documentId, false);
      await navigator.clipboard.writeText(res.markdown);
      flashOk("Highlights copied to clipboard.");
    } catch (err) {
      setError("Failed to copy highlights: " + messageOf(err));
    }
  }

  const activeIsHighlighted = activeSegmentId
    ? highlights.some((h) => h.segment_id === activeSegmentId)
    : false;

  return (
    <section className="ws-card">
      <div className="ws-card-head">
        <span className="ws-card-title">Notes &amp; Highlights</span>
        <div className="chip-row chip-row-tight">
          {notes.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleExportNotes}
            >
              Copy notes
            </button>
          )}
          {highlights.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleExportHighlights}
            >
              Copy highlights
            </button>
          )}
        </div>
      </div>
      <div className="ws-card-body">
        <div className="context-hint context-hint-row">
          <span>
            {activeSegmentId
              ? "Notes save to this document and remember the selected segment."
              : "No segment selected — saving a document note."}
          </span>
          {activeSegmentId && (
            <button
              type="button"
              className={`btn btn-sm${activeIsHighlighted ? " btn-accent" : ""}`}
              onClick={handleToggleHighlight}
            >
              {activeIsHighlighted ? "Highlighted" : "Highlight"}
            </button>
          )}
        </div>

        <form onSubmit={handleSaveNote} className="note-form">
          <textarea
            className="field field-textarea"
            value={newNoteContent}
            onChange={(e) => setNewNoteContent(e.target.value)}
            placeholder={
              activeSegmentId
                ? "Add a note about this segment…"
                : "Add a document note…"
            }
            disabled={isSaving}
          />
          <button
            type="submit"
            className="btn btn-accent btn-block"
            disabled={isSaving || !newNoteContent.trim()}
          >
            {isSaving ? "Saving…" : "Save note"}
          </button>
        </form>

        {error && <div className="inline-error">{error}</div>}
        {okMessage && <div className="inline-ok">{okMessage}</div>}

        <div className="note-list">
          {notes.length === 0 ? (
            <p className="list-empty">No notes saved yet.</p>
          ) : (
            notes.map((note) => (
              <div key={note.id} className="note-row">
                {(note.metadata?.active_segment_id as string | undefined) && (
                  <div className="note-anchor">Anchored to a segment</div>
                )}
                <div className="note-body">{note.content_markdown ?? note.content}</div>
                <div className="note-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={async () => {
                      if (!documentId) return;
                      const res = await exportStudyArtifactMarkdown(documentId, note.id, false);
                      await navigator.clipboard.writeText(res.markdown);
                      flashOk("Note Markdown copied.");
                    }}
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    onClick={() => handleDeleteNote(note.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
