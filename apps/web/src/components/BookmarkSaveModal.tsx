// Modal for saving or updating a bookmark on the active segment.
// Fetches folders itself, shows a folder picker + note, and calls the API on save.

import { useEffect, useRef, useState } from "react";
import type { Bookmark, BookmarkFolder, DocumentSummary, Segment } from "../types";
import {
  checkSegmentBookmark,
  createBookmark,
  createBookmarkFolder,
  deleteBookmark,
  listBookmarkFolders,
  updateBookmark,
} from "../api/client";

interface BookmarkSaveModalProps {
  segment: Segment;
  document: DocumentSummary;
  onClose: () => void;
  onSaved?: (bookmark: Bookmark) => void;
  onDeleted?: (bookmarkId: string) => void;
}

const PRESET_COLORS = [
  "#b89155", "#c47f5a", "#7a9e6e", "#5b87b5", "#9b72c0", "#c05e6e",
];

export function BookmarkSaveModal({
  segment,
  document,
  onClose,
  onSaved,
  onDeleted,
}: BookmarkSaveModalProps) {
  const [folders, setFolders] = useState<BookmarkFolder[]>([]);
  const [existing, setExisting] = useState<Bookmark | null | undefined>(undefined); // undefined = loading
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [color, setColor] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const noteRef = useRef<HTMLTextAreaElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([
      listBookmarkFolders(),
      checkSegmentBookmark(document.document_id, segment.id),
    ]).then(([foldersResult, checkResult]) => {
      setFolders(foldersResult);
      const bm = checkResult.bookmark ?? null;
      setExisting(bm);
      if (bm) {
        setNote(bm.note ?? "");
        setSelectedFolderId(bm.folder_id ?? null);
        setColor(bm.color ?? null);
      }
    }).catch(() => {
      setExisting(null);
    });
  }, [document.document_id, segment.id]);

  useEffect(() => {
    if (existing !== undefined) {
      noteRef.current?.focus();
    }
  }, [existing]);

  function handleOverlayClick(event: React.MouseEvent) {
    if (event.target === overlayRef.current) onClose();
  }

  async function handleSave() {
    setError(null);
    setIsSaving(true);
    try {
      let result: Bookmark;
      if (existing) {
        result = await updateBookmark(existing.id, {
          note: note.trim() || null,
          folder_id: selectedFolderId ?? null,
          color: color ?? null,
        });
      } else {
        result = await createBookmark({
          document_id: document.document_id,
          segment_id: segment.id,
          text: segment.display_text,
          block_id: segment.block_id,
          page_number: segment.page_number,
          note: note.trim() || null,
          folder_id: selectedFolderId ?? null,
          color: color ?? null,
        });
      }
      onSaved?.(result);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save bookmark.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!existing) return;
    setIsDeleting(true);
    try {
      await deleteBookmark(existing.id);
      onDeleted?.(existing.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove bookmark.");
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleCreateFolder() {
    const name = newFolderName.trim();
    if (!name) return;
    setIsCreatingFolder(true);
    try {
      const folder = await createBookmarkFolder({ name });
      setFolders((current) => [...current, folder]);
      setSelectedFolderId(folder.id);
      setNewFolderName("");
    } catch {
      // silently ignore
    } finally {
      setIsCreatingFolder(false);
    }
  }

  const isLoading = existing === undefined;
  const previewText = segment.display_text.slice(0, 200) + (segment.display_text.length > 200 ? "…" : "");

  return (
    <div className="modal-overlay" ref={overlayRef} onClick={handleOverlayClick}>
      <div className="bookmark-modal" role="dialog" aria-modal="true" aria-label="Save bookmark">
        <header className="bookmark-modal-header">
          <h3>{existing ? "Edit Bookmark" : "Save Bookmark"}</h3>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        </header>

        <div className="bookmark-modal-preview">
          <span className="bookmark-modal-page">Page {segment.page_number}</span>
          <p className="bookmark-modal-text">{previewText}</p>
        </div>

        {isLoading ? (
          <div className="bookmark-modal-loading">Checking…</div>
        ) : (
          <>
            <div className="bookmark-modal-section">
              <label className="bookmark-modal-label">Folder</label>
              <div className="bookmark-folder-picker">
                <button
                  type="button"
                  className={`bookmark-folder-chip${selectedFolderId === null ? " selected" : ""}`}
                  onClick={() => setSelectedFolderId(null)}
                >
                  No folder
                </button>
                {folders.map((folder) => (
                  <button
                    key={folder.id}
                    type="button"
                    className={`bookmark-folder-chip${selectedFolderId === folder.id ? " selected" : ""}`}
                    style={{ "--folder-color": folder.color } as React.CSSProperties}
                    onClick={() => setSelectedFolderId(folder.id)}
                  >
                    {folder.name}
                  </button>
                ))}
              </div>
              <div className="bookmark-new-folder-row">
                <input
                  type="text"
                  className="bookmark-new-folder-input"
                  placeholder="New folder name…"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleCreateFolder(); }}
                />
                <button
                  type="button"
                  className="bookmark-new-folder-btn"
                  disabled={!newFolderName.trim() || isCreatingFolder}
                  onClick={handleCreateFolder}
                >
                  Add
                </button>
              </div>
            </div>

            <div className="bookmark-modal-section">
              <label className="bookmark-modal-label" htmlFor="bookmark-color">Color</label>
              <div className="bookmark-color-row" id="bookmark-color">
                <button
                  type="button"
                  className={`bookmark-color-swatch swatch-none${color === null ? " selected" : ""}`}
                  onClick={() => setColor(null)}
                  title="No color"
                >
                  ✕
                </button>
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`bookmark-color-swatch${color === c ? " selected" : ""}`}
                    style={{ background: c }}
                    onClick={() => setColor(c)}
                    title={c}
                  />
                ))}
              </div>
            </div>

            <div className="bookmark-modal-section">
              <label className="bookmark-modal-label" htmlFor="bookmark-note">Note</label>
              <textarea
                id="bookmark-note"
                ref={noteRef}
                className="bookmark-note-input"
                placeholder="Add a personal note (optional)…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
              />
            </div>

            {error && <p className="bookmark-modal-error">{error}</p>}

            <div className="bookmark-modal-actions">
              {existing && (
                <button
                  type="button"
                  className="btn-danger-sm"
                  disabled={isDeleting}
                  onClick={handleDelete}
                >
                  {isDeleting ? "Removing…" : "Remove bookmark"}
                </button>
              )}
              <div className="bookmark-modal-actions-right">
                <button type="button" className="btn-ghost" onClick={onClose}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={isSaving}
                  onClick={handleSave}
                >
                  {isSaving ? "Saving…" : existing ? "Update" : "Save"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
