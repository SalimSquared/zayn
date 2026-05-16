import { useState, useEffect } from "react";
import type { Note, Highlight } from "../types";
import { getNotes, createNote, deleteNote, getHighlights, createHighlight, deleteHighlight, exportNotesMarkdown, exportHighlightsMarkdown } from "../api/client";
import { messageOf } from "../format";

interface StudyNotesPanelProps {
  documentSelected: boolean;
  documentId: string | null;
  activeSegmentId: string | null;
  highlights: Highlight[];
  onHighlightsChange: (highlights: Highlight[]) => void;
}

export function StudyNotesPanel({
  documentSelected,
  documentId,
  activeSegmentId,
  highlights,
  onHighlightsChange,
}: StudyNotesPanelProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [newNoteContent, setNewNoteContent] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNewNoteContent("");
    setError(null);
    if (documentId) {
      getNotes(documentId)
        .then(setNotes)
        .catch(err => console.warn("Failed to load notes", err));
      getHighlights(documentId)
        .then(onHighlightsChange)
        .catch(err => console.warn("Failed to load highlights", err));
    } else {
      setNotes([]);
      onHighlightsChange([]);
    }
  }, [documentId]);

  async function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    if (!documentId || !newNoteContent.trim()) return;

    setIsSaving(true);
    setError(null);
    try {
      const note = await createNote(documentId, {
        content: newNoteContent,
        segment_id: activeSegmentId
      });
      setNotes([note, ...notes]);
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
      await deleteNote(documentId, noteId);
      setNotes(notes.filter(n => n.id !== noteId));
    } catch (err) {
      console.warn("Failed to delete note", err);
    }
  }

  async function handleToggleHighlight() {
    if (!documentId || !activeSegmentId) return;
    
    const existing = highlights.find(h => h.segment_id === activeSegmentId);
    try {
      if (existing) {
        await deleteHighlight(documentId, existing.id);
        onHighlightsChange(highlights.filter(h => h.id !== existing.id));
      } else {
        const highlight = await createHighlight(documentId, { segment_id: activeSegmentId, color: "gold" });
        onHighlightsChange([...highlights, highlight]);
      }
    } catch (err) {
      setError("Failed to toggle highlight: " + messageOf(err));
    }
  }

  async function handleExportNotes() {
    if (!documentId) return;
    try {
      const res = await exportNotesMarkdown(documentId, false);
      await navigator.clipboard.writeText(res.markdown);
      alert("Notes copied to clipboard!");
    } catch (err) {
      setError("Failed to copy notes: " + messageOf(err));
    }
  }

  async function handleExportHighlights() {
    if (!documentId) return;
    try {
      const res = await exportHighlightsMarkdown(documentId, false);
      await navigator.clipboard.writeText(res.markdown);
      alert("Highlights copied to clipboard!");
    } catch (err) {
      setError("Failed to copy highlights: " + messageOf(err));
    }
  }

  if (!documentSelected) return null;

  const activeIsHighlighted = activeSegmentId ? highlights.some(h => h.segment_id === activeSegmentId) : false;

  return (
    <section className="panel-card">
      <div className="card-head">
        <h3 className="card-title">Study Notes</h3>
        <div style={{ display: "flex", gap: "4px" }}>
          {notes.length > 0 && (
            <button title="Copy Notes" onClick={handleExportNotes} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "0.8rem", color: "#666" }}>
              📋 N
            </button>
          )}
          {highlights.length > 0 && (
            <button title="Copy Highlights" onClick={handleExportHighlights} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "0.8rem", color: "#666" }}>
              📋 H
            </button>
          )}
        </div>
      </div>
      <div className="card-body">
        <div style={{ marginBottom: "12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: "0.8rem", color: "#666" }}>
            {activeSegmentId ? `Segment: ${activeSegmentId}` : "Document Note"}
          </div>
          {activeSegmentId && (
            <button
              type="button"
              className="upload-btn"
              style={{ padding: "4px 8px", fontSize: "0.75rem", backgroundColor: activeIsHighlighted ? "#ffd700" : undefined, color: activeIsHighlighted ? "#000" : undefined }}
              onClick={handleToggleHighlight}
            >
              {activeIsHighlighted ? "Highlighted" : "Highlight selected"}
            </button>
          )}
        </div>

        <form onSubmit={handleSaveNote} style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "16px" }}>
          <textarea
            value={newNoteContent}
            onChange={(e) => setNewNoteContent(e.target.value)}
            placeholder={activeSegmentId ? "Add a note about this segment..." : "Add a document note..."}
            className="parser-select"
            style={{ minHeight: "60px", resize: "vertical", fontFamily: "inherit", padding: "8px" }}
            disabled={isSaving}
          />
          <button
            type="submit"
            className="apply-btn"
            disabled={isSaving || !newNoteContent.trim()}
          >
            {isSaving ? "Saving..." : "Save Note"}
          </button>
        </form>

        {error && (
          <div style={{ marginBottom: "12px", color: "#d9534f", fontSize: "0.85rem", padding: "8px", backgroundColor: "#fdf0ef", borderRadius: "4px" }}>
            {error}
          </div>
        )}

        <div className="notes-list" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {notes.length === 0 ? (
            <div style={{ color: "#999", fontSize: "0.85rem", fontStyle: "italic", textAlign: "center" }}>
              No notes saved yet.
            </div>
          ) : (
            notes.map(note => (
              <div key={note.id} style={{ padding: "10px", backgroundColor: "#f9f9f9", borderRadius: "4px", fontSize: "0.85rem" }}>
                {note.segment_id && <div style={{ fontSize: "0.75rem", color: "#888", marginBottom: "4px" }}>Segment {note.segment_id}</div>}
                <div style={{ whiteSpace: "pre-wrap" }}>{note.content}</div>
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "4px" }}>
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(note.id)}
                    style={{ background: "none", border: "none", color: "#d9534f", fontSize: "0.75rem", cursor: "pointer" }}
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