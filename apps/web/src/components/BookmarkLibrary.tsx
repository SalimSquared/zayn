// The global bookmark library panel — folder sidebar + bookmark list.
// Each bookmark shows its document, page, and text. Clicking navigates to it.

import { useEffect, useRef, useState } from "react";
import type { Bookmark, BookmarkFolder } from "../types";
import {
  createBookmarkFolder,
  deleteBookmark,
  deleteBookmarkFolder,
  listBookmarkFolders,
  listBookmarks,
  updateBookmark,
  updateBookmarkFolder,
} from "../api/client";
import { prettyTitle } from "../format";

interface BookmarkLibraryProps {
  onClose: () => void;
  onNavigate: (documentId: string, segmentId: string) => void;
}

type FolderFilter = "all" | "unfiled" | string; // string = folder id

export function BookmarkLibrary({ onClose, onNavigate }: BookmarkLibraryProps) {
  const [folders, setFolders] = useState<BookmarkFolder[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [activeFilter, setActiveFilter] = useState<FolderFilter>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [editingBookmarkId, setEditingBookmarkId] = useState<string | null>(null);
  const [editingNote, setEditingNote] = useState("");
  const [confirmDeleteBookmarkId, setConfirmDeleteBookmarkId] = useState<string | null>(null);
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadAll();
  }, []);

  async function loadAll() {
    setIsLoading(true);
    try {
      const [foldersResult, bookmarksResult] = await Promise.all([
        listBookmarkFolders(),
        listBookmarks(),
      ]);
      setFolders(foldersResult);
      setBookmarks(bookmarksResult);
    } catch {
      // silently fail
    } finally {
      setIsLoading(false);
    }
  }

  function handleOverlayClick(event: React.MouseEvent) {
    if (event.target === overlayRef.current) onClose();
  }

  const visibleBookmarks = bookmarks.filter((bm) => {
    if (activeFilter === "all") return true;
    if (activeFilter === "unfiled") return bm.folder_id === null;
    return bm.folder_id === activeFilter;
  });

  async function handleCreateFolder() {
    const name = newFolderName.trim();
    if (!name) return;
    setIsCreatingFolder(true);
    try {
      const folder = await createBookmarkFolder({ name });
      setFolders((current) => [...current, folder]);
      setNewFolderName("");
      setActiveFilter(folder.id);
    } catch {
      // ignore
    } finally {
      setIsCreatingFolder(false);
    }
  }

  async function handleRenameFolder(folderId: string) {
    const name = editingFolderName.trim();
    if (!name) { setEditingFolderId(null); return; }
    try {
      const updated = await updateBookmarkFolder(folderId, { name });
      setFolders((current) => current.map((f) => f.id === folderId ? updated : f));
    } catch {
      // ignore
    } finally {
      setEditingFolderId(null);
    }
  }

  async function handleDeleteFolder(folderId: string) {
    try {
      await deleteBookmarkFolder(folderId);
      setFolders((current) => current.filter((f) => f.id !== folderId));
      setBookmarks((current) => current.map((bm) =>
        bm.folder_id === folderId ? { ...bm, folder_id: null, folder_name: null, folder_color: null } : bm
      ));
      if (activeFilter === folderId) setActiveFilter("all");
    } catch {
      // ignore
    } finally {
      setConfirmDeleteFolderId(null);
    }
  }

  async function handleSaveBookmarkNote(bookmarkId: string) {
    try {
      const updated = await updateBookmark(bookmarkId, {
        note: editingNote.trim() || null,
        folder_id: "__keep__",
      });
      setBookmarks((current) => current.map((bm) => bm.id === bookmarkId ? updated : bm));
    } catch {
      // ignore
    } finally {
      setEditingBookmarkId(null);
    }
  }

  async function handleDeleteBookmark(bookmarkId: string) {
    try {
      await deleteBookmark(bookmarkId);
      setBookmarks((current) => current.filter((bm) => bm.id !== bookmarkId));
    } catch {
      // ignore
    } finally {
      setConfirmDeleteBookmarkId(null);
    }
  }

  async function handleMoveBookmark(bookmarkId: string, folderId: string | null) {
    try {
      const updated = await updateBookmark(bookmarkId, { folder_id: folderId });
      setBookmarks((current) => current.map((bm) => bm.id === bookmarkId ? updated : bm));
    } catch {
      // ignore
    }
  }

  const unfiledCount = bookmarks.filter((bm) => bm.folder_id === null).length;

  return (
    <div className="modal-overlay bookmark-library-overlay" ref={overlayRef} onClick={handleOverlayClick}>
      <div className="bookmark-library" role="dialog" aria-modal="true" aria-label="Bookmark library">
        <header className="bookmark-library-header">
          <h2>Bookmarks</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        </header>

        <div className="bookmark-library-body">
          {/* Folder sidebar */}
          <nav className="bookmark-library-sidebar" aria-label="Bookmark folders">
            <button
              type="button"
              className={`bk-folder-item${activeFilter === "all" ? " active" : ""}`}
              onClick={() => setActiveFilter("all")}
            >
              <span className="bk-folder-name">All bookmarks</span>
              <span className="bk-folder-count">{bookmarks.length}</span>
            </button>
            <button
              type="button"
              className={`bk-folder-item${activeFilter === "unfiled" ? " active" : ""}`}
              onClick={() => setActiveFilter("unfiled")}
            >
              <span className="bk-folder-name">Unfiled</span>
              <span className="bk-folder-count">{unfiledCount}</span>
            </button>

            {folders.length > 0 && <div className="bk-folder-divider" />}

            {folders.map((folder) => (
              <div
                key={folder.id}
                className={`bk-folder-item${activeFilter === folder.id ? " active" : ""}`}
              >
                {editingFolderId === folder.id ? (
                  <input
                    type="text"
                    className="bk-folder-rename-input"
                    value={editingFolderName}
                    autoFocus
                    onChange={(e) => setEditingFolderName(e.target.value)}
                    onBlur={() => handleRenameFolder(folder.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleRenameFolder(folder.id);
                      if (e.key === "Escape") setEditingFolderId(null);
                    }}
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      className="bk-folder-select"
                      onClick={() => setActiveFilter(folder.id)}
                    >
                      <span
                        className="bk-folder-dot"
                        style={{ background: folder.color }}
                      />
                      <span className="bk-folder-name">{folder.name}</span>
                      <span className="bk-folder-count">{folder.bookmark_count}</span>
                    </button>
                    <button
                      type="button"
                      className="bk-folder-edit-btn"
                      title="Rename"
                      onClick={() => {
                        setEditingFolderId(folder.id);
                        setEditingFolderName(folder.name);
                      }}
                    >
                      ✎
                    </button>
                    {confirmDeleteFolderId === folder.id ? (
                      <span className="bk-folder-delete-confirm">
                        <button
                          type="button"
                          className="bk-folder-delete-yes"
                          onClick={() => handleDeleteFolder(folder.id)}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          className="bk-folder-delete-no"
                          onClick={() => setConfirmDeleteFolderId(null)}
                        >
                          ✕
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="bk-folder-edit-btn"
                        title="Delete folder"
                        onClick={() => setConfirmDeleteFolderId(folder.id)}
                      >
                        🗑
                      </button>
                    )}
                  </>
                )}
              </div>
            ))}

            <div className="bk-new-folder-row">
              <input
                type="text"
                className="bk-new-folder-input"
                placeholder="New folder…"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleCreateFolder(); }}
              />
              <button
                type="button"
                className="bk-new-folder-btn"
                disabled={!newFolderName.trim() || isCreatingFolder}
                onClick={handleCreateFolder}
              >
                +
              </button>
            </div>
          </nav>

          {/* Bookmark list */}
          <div className="bookmark-library-list">
            {isLoading ? (
              <p className="bk-list-empty">Loading…</p>
            ) : visibleBookmarks.length === 0 ? (
              <p className="bk-list-empty">No bookmarks yet. Click "Bookmark" in the reader to save passages.</p>
            ) : (
              visibleBookmarks.map((bm) => (
                <div
                  key={bm.id}
                  className="bk-item"
                  style={bm.color ? { "--bk-color": bm.color } as React.CSSProperties : undefined}
                >
                  <div className="bk-item-meta">
                    {bm.color && <span className="bk-item-color-dot" style={{ background: bm.color }} />}
                    <span className="bk-item-doc">{prettyTitle(bm.document_filename ?? bm.document_id)}</span>
                    {bm.page_number && <span className="bk-item-page">p. {bm.page_number}</span>}
                    {bm.folder_name && (
                      <span
                        className="bk-item-folder"
                        style={{ color: bm.folder_color ?? undefined }}
                      >
                        {bm.folder_name}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="bk-item-text"
                    onClick={() => {
                      onNavigate(bm.document_id, bm.segment_id);
                      onClose();
                    }}
                    title="Go to this passage"
                  >
                    {bm.text.slice(0, 240)}{bm.text.length > 240 ? "…" : ""}
                  </button>

                  {bm.note && editingBookmarkId !== bm.id && (
                    <p className="bk-item-note">{bm.note}</p>
                  )}

                  {editingBookmarkId === bm.id ? (
                    <div className="bk-item-note-edit">
                      <textarea
                        className="bk-item-note-input"
                        value={editingNote}
                        autoFocus
                        rows={2}
                        onChange={(e) => setEditingNote(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setEditingBookmarkId(null);
                          if (e.key === "Enter" && e.metaKey) handleSaveBookmarkNote(bm.id);
                        }}
                      />
                      <div className="bk-item-note-edit-actions">
                        <button
                          type="button"
                          className="btn-primary sm"
                          onClick={() => handleSaveBookmarkNote(bm.id)}
                        >
                          Save note
                        </button>
                        <button
                          type="button"
                          className="btn-ghost sm"
                          onClick={() => setEditingBookmarkId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div className="bk-item-actions">
                    <button
                      type="button"
                      className="bk-item-action-btn"
                      onClick={() => {
                        setEditingBookmarkId(bm.id);
                        setEditingNote(bm.note ?? "");
                      }}
                    >
                      {bm.note ? "Edit note" : "Add note"}
                    </button>

                    <select
                      className="bk-item-folder-select"
                      value={bm.folder_id ?? ""}
                      onChange={(e) => handleMoveBookmark(bm.id, e.target.value || null)}
                      aria-label="Move to folder"
                    >
                      <option value="">No folder</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>

                    {confirmDeleteBookmarkId === bm.id ? (
                      <span className="bk-item-delete-confirm">
                        <button
                          type="button"
                          className="bk-item-delete-yes"
                          onClick={() => handleDeleteBookmark(bm.id)}
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          className="bk-item-delete-no"
                          onClick={() => setConfirmDeleteBookmarkId(null)}
                        >
                          ✕
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="bk-item-action-btn danger"
                        onClick={() => setConfirmDeleteBookmarkId(bm.id)}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
