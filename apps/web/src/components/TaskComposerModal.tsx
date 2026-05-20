import { useState } from "react";
import type {
  LocalTask,
  LocalTaskKind,
  LocalTaskPriority,
} from "../types";
import { createTask } from "../api/client";
import { messageOf } from "../format";

export interface TaskComposerInitial {
  title?: string;
  description?: string;
  kind?: LocalTaskKind;
  priority?: LocalTaskPriority;
  due_date?: string | null;
  reminder_at?: string | null;
  document_id?: string | null;
  conversation_id?: string | null;
  source_message_ids?: string[];
  tags?: string[];
  metadata?: Record<string, unknown>;
}

interface TaskComposerModalProps {
  initial?: TaskComposerInitial;
  title?: string;
  onClose: () => void;
  onCreated?: (task: LocalTask) => void;
  onSubmitTask?: (payload: Required<Pick<TaskComposerInitial, "title">> & TaskComposerInitial) => Promise<LocalTask | null>;
}

const PRIORITIES: LocalTaskPriority[] = ["low", "normal", "high"];

export function TaskComposerModal({
  initial,
  title = "Create Task",
  onClose,
  onCreated,
  onSubmitTask,
}: TaskComposerModalProps) {
  const [taskTitle, setTaskTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [kind, setKind] = useState<LocalTaskKind>(initial?.kind ?? "task");
  const [priority, setPriority] = useState<LocalTaskPriority>(initial?.priority ?? "normal");
  const [dueDate, setDueDate] = useState(initial?.due_date ?? "");
  const [reminderAt, setReminderAt] = useState(initial?.reminder_at ?? "");
  const [tags, setTags] = useState((initial?.tags ?? []).join(", "));
  const [created, setCreated] = useState<LocalTask | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function submit() {
    if (!taskTitle.trim()) return;
    setIsSaving(true);
    setError(null);
    try {
      const payload = {
        title: taskTitle.trim(),
        description: description.trim(),
        kind,
        priority,
        due_date: dueDate || null,
        reminder_at: reminderAt || null,
        document_id: initial?.document_id ?? null,
        conversation_id: initial?.conversation_id ?? null,
        source_message_ids: initial?.source_message_ids ?? [],
        tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
        metadata: initial?.metadata ?? {},
      };
      const task = onSubmitTask
        ? await onSubmitTask(payload)
        : (await createTask(payload)).task;
      if (task) {
        setCreated(task);
        onCreated?.(task);
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="modal-scrim" role="presentation">
      <section className="modal task-composer-modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <div>
            <div className="modal-title">{title}</div>
            <div className="document-tool-subtitle">
              Local only · editable before creation
            </div>
          </div>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="modal-body task-composer-body">
          {created ? (
            <div className="task-created-state">
              <div className="artifact-chat-kicker">
                {created.kind === "follow_up" ? "Follow-up created" : "Task created"}
              </div>
              <h3>{created.title}</h3>
              <p>{created.description || "Saved to local Zayn tasks."}</p>
              <div className="briefing-actions">
                <button type="button" className="btn btn-accent btn-sm" onClick={onClose}>
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              <label className="settings-field">
                <span className="field-label">Title</span>
                <input
                  className="field"
                  value={taskTitle}
                  onChange={(event) => setTaskTitle(event.target.value)}
                  placeholder="What needs to happen?"
                  autoFocus
                />
              </label>
              <label className="settings-field">
                <span className="field-label">Description</span>
                <textarea
                  className="field"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={4}
                  placeholder="Add useful context for future Salim..."
                />
              </label>
              <div className="settings-grid">
                <label className="settings-field">
                  <span className="field-label">Kind</span>
                  <select className="field" value={kind} onChange={(event) => setKind(event.target.value as LocalTaskKind)}>
                    <option value="task">Task</option>
                    <option value="follow_up">Follow-up</option>
                  </select>
                </label>
                <label className="settings-field">
                  <span className="field-label">Priority</span>
                  <select className="field" value={priority} onChange={(event) => setPriority(event.target.value as LocalTaskPriority)}>
                    {PRIORITIES.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label className="settings-field">
                  <span className="field-label">Due date</span>
                  <input className="field" type="date" value={dueDate ?? ""} onChange={(event) => setDueDate(event.target.value)} />
                </label>
                <label className="settings-field">
                  <span className="field-label">Reminder</span>
                  <input className="field" type="datetime-local" value={reminderAt ?? ""} onChange={(event) => setReminderAt(event.target.value)} />
                </label>
              </div>
              <label className="settings-field">
                <span className="field-label">Tags</span>
                <input
                  className="field"
                  value={tags}
                  onChange={(event) => setTags(event.target.value)}
                  placeholder="from_zayn, follow_up"
                />
              </label>
              {initial?.document_id && (
                <div className="tool-trace-summary">Linked to current document.</div>
              )}
              {error && <div className="inline-error">{error}</div>}
              <div className="briefing-actions">
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={submit}
                  disabled={isSaving || !taskTitle.trim()}
                >
                  {isSaving ? "Creating..." : "Create"}
                </button>
                <button type="button" className="btn btn-ghost" onClick={onClose}>
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
