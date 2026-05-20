import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { LocalTask, LocalTaskPriority } from "../types";
import { confirmAction, createTask, deleteTask, listTasks, proposeAction, updateTask } from "../api/client";
import { messageOf } from "../format";

interface TasksPanelProps {
  documentId: string | null;
}

const PRIORITIES: LocalTaskPriority[] = ["low", "normal", "high"];

export function TasksPanel({ documentId }: TasksPanelProps) {
  const [tasks, setTasks] = useState<LocalTask[]>([]);
  const [showCompleted, setShowCompleted] = useState(false);
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<LocalTaskPriority>("normal");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadTasks();
  }, [documentId]);

  async function loadTasks() {
    try {
      const res = await listTasks(documentId ? { document_id: documentId } : {});
      setTasks(res.tasks);
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setIsSaving(true);
    setError(null);
    try {
      const res = await createTask({
        title,
        priority,
        document_id: documentId,
        tags: documentId ? ["document"] : ["global"],
      });
      setTasks((current) => [res.task, ...current]);
      setTitle("");
      setPriority("normal");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsSaving(false);
    }
  }

  async function patchTask(task: LocalTask, patch: Partial<LocalTask>) {
    try {
      const res = await updateTask(task.id, patch);
      setTasks((current) => current.map((item) => item.id === task.id ? res.task : item));
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function handleDelete(task: LocalTask) {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    try {
      await deleteTask(task.id);
      setTasks((current) => current.filter((item) => item.id !== task.id));
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function addToAppleReminders(task: LocalTask) {
    if (!window.confirm(`Create an Apple Reminder for "${task.title}"?`)) return;
    setError(null);
    try {
      const proposed = await proposeAction({
        type: "create_apple_reminder",
        title: task.title,
        description: task.description || "Created from a local Zayn task.",
        payload: {
          title: task.title,
          notes: task.description,
          due_date: task.reminder_at || task.due_date || null,
          linked_zayn_task_id: task.id,
          document_id: task.document_id,
          conversation_id: task.conversation_id,
          source_message_ids: task.source_message_ids,
        },
        source: {
          document_id: task.document_id,
          conversation_id: task.conversation_id,
          task_id: task.id,
          source_message_ids: task.source_message_ids,
        },
      });
      await confirmAction(proposed.action.id);
      await loadTasks();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  const visibleTasks = useMemo(
    () =>
      tasks.filter((task) =>
        showCompleted
          ? task.status === "completed"
          : task.status === "open" || task.status === "in_progress",
      ),
    [tasks, showCompleted],
  );

  return (
    <section className="ws-card tasks-panel">
      <div className="ws-card-head">
        <span className="ws-card-title">Tasks</span>
        <span className="status-pill">
          {tasks.filter((task) => task.status === "open" || task.status === "in_progress").length} open
        </span>
      </div>
      <div className="ws-card-body">
        <p className="ws-note">
          Local tasks and follow-ups Zayn creates from conversations. Nothing leaves this app.
        </p>

        <form className="task-form" onSubmit={handleCreate}>
          <input
            className="field"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Add a local task..."
            disabled={isSaving}
          />
          <div className="settings-grid">
            <label className="settings-field">
              <span className="field-label">Priority</span>
              <select
                className="field"
                value={priority}
                onChange={(event) => setPriority(event.target.value as LocalTaskPriority)}
                disabled={isSaving}
              >
                {PRIORITIES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="btn btn-accent"
              disabled={isSaving || !title.trim()}
            >
              Add
            </button>
          </div>
        </form>

        <div className="chip-row">
          <button
            type="button"
            className={`btn btn-sm${!showCompleted ? " btn-accent" : ""}`}
            onClick={() => setShowCompleted(false)}
          >
            Open
          </button>
          <button
            type="button"
            className={`btn btn-sm${showCompleted ? " btn-accent" : ""}`}
            onClick={() => setShowCompleted(true)}
          >
            Completed
          </button>
        </div>

        {error && <div className="inline-error">{error}</div>}

        <div className="task-list">
          {visibleTasks.length === 0 ? (
            <p className="list-empty">
              {showCompleted ? "No completed tasks yet." : "No open tasks yet."}
            </p>
          ) : (
            visibleTasks.map((task) => (
              <article key={task.id} className="task-card">
                <div>
                  <div className="task-title">{task.title}</div>
                  {task.description && (
                    <div className="task-description">{task.description}</div>
                  )}
                  <div className="task-meta">
                    {task.kind === "follow_up" ? "Follow-up" : "Task"} · {task.priority}
                    {task.document_id ? " · linked to this document" : " · global"}
                  </div>
                </div>
                <div className="task-actions">
                  {task.status !== "completed" ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => patchTask(task, { status: "completed" })}
                    >
                      Complete
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => patchTask(task, { status: "open" })}
                    >
                      Reopen
                    </button>
                  )}
                  {task.status !== "completed" && !task.metadata?.apple_reminder_created && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => addToAppleReminders(task)}
                    >
                      Add to Reminders
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => handleDelete(task)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
