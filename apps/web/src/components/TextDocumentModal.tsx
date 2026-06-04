import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

interface TextDocumentModalProps {
  mode: "create" | "edit";
  initialTitle?: string;
  initialText?: string;
  isSaving: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (payload: { title?: string; text: string }) => void;
}

const MIN_TEXT_CHARS = 12;

export function TextDocumentModal({
  mode,
  initialTitle = "",
  initialText = "",
  isSaving,
  error = null,
  onCancel,
  onConfirm,
}: TextDocumentModalProps) {
  const [title, setTitle] = useState(initialTitle.replace(/\.txt$/i, ""));
  const [text, setText] = useState(initialText);

  useEffect(() => {
    setTitle(initialTitle.replace(/\.txt$/i, ""));
    setText(initialText);
  }, [initialTitle, initialText]);

  const normalizedText = useMemo(() => text.trim(), [text]);
  const canConfirm = normalizedText.length >= MIN_TEXT_CHARS && !isSaving;
  const wordCount = useMemo(
    () => normalizedText.split(/\s+/).filter(Boolean).length,
    [normalizedText],
  );

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canConfirm) return;
    onConfirm({ title: title.trim() || undefined, text: normalizedText });
  }

  return (
    <div className="modal-scrim" role="presentation" onMouseDown={onCancel}>
      <section
        className="modal text-document-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="text-document-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <form onSubmit={handleSubmit}>
          <div className="modal-head">
            <div>
              <h2 id="text-document-title" className="modal-title">
                {mode === "edit" ? "Edit Pasted Text" : "Import Pasted Text"}
              </h2>
              <p className="document-tool-subtitle">
                Zayn will turn this into a normal readable source with chat, TTS,
                notes, Knowledge Weaving, and Obsidian workspace support.
              </p>
            </div>
            <button
              type="button"
              className="modal-close"
              onClick={onCancel}
              aria-label="Close"
              disabled={isSaving}
            >
              ×
            </button>
          </div>

          <div className="modal-body text-document-body">
            <label className="settings-field">
              <span className="field-label">Title</span>
              <input
                className="field"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Optional title"
                disabled={isSaving}
              />
            </label>

            <label className="settings-field text-document-source-field">
              <span className="field-label">Text</span>
              <textarea
                className="field text-document-textarea"
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Paste or edit the text you want Zayn to read..."
                disabled={isSaving}
                autoFocus
              />
            </label>

            <div className="text-document-meta">
              <span>{normalizedText.length.toLocaleString()} characters</span>
              <span>{wordCount.toLocaleString()} words</span>
              {normalizedText.length > 0 && normalizedText.length < MIN_TEXT_CHARS && (
                <span className="text-document-warning">
                  Add a little more text before importing.
                </span>
              )}
            </div>

            {error && <p className="settings-error">{error}</p>}
          </div>

          <div className="modal-foot">
            <button
              type="button"
              className="btn-secondary"
              onClick={onCancel}
              disabled={isSaving}
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={!canConfirm}>
              {isSaving
                ? mode === "edit"
                  ? "Saving…"
                  : "Importing…"
                : mode === "edit"
                ? "Save Text"
                : "Create Text Document"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
