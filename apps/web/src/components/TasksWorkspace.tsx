import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  clearCompletedTasks,
  completeTask,
  createTask,
  deleteTask,
  getTaskSummary,
  listTasks,
  reopenTask,
  updateTask,
} from "../api/client";
import { formatDate, messageOf } from "../format";
import type { BackendStatus, LocalTask, LocalTaskPriority, TaskSummary } from "../types";

type TaskView = "today" | "open" | "overdue" | "completed";

interface TasksWorkspaceProps {
  backendStatus: BackendStatus;
  onOpenBriefing: () => void;
}

const PRIORITIES: LocalTaskPriority[] = ["low", "normal", "high"];

function dueDateOf(task: LocalTask): Date | null {
  if (!task.due_date) return null;
  const parsed = new Date(task.due_date);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
}

function taskMatchesView(task: LocalTask, view: TaskView): boolean {
  const today = new Date();
  const due = dueDateOf(task);
  if (view === "completed") return task.status === "completed";
  if (task.status !== "open" && task.status !== "in_progress") return false;
  if (view === "today") return Boolean(due && isSameDay(due, today));
  if (view === "overdue") return Boolean(due && due < new Date(today.toDateString()));
  return true;
}

function dayPlan(summary: TaskSummary | null): string[] {
  if (!summary) return ["Load local task context.", "Choose one visible next action."];
  const lines = [];
  if (summary.overdue) lines.push(`Clear ${summary.overdue} overdue local task${summary.overdue === 1 ? "" : "s"}.`);
  if (summary.due_today) lines.push(`Protect time for ${summary.due_today} task${summary.due_today === 1 ? "" : "s"} due today.`);
  if (summary.high_priority_open) lines.push(`Start one of the ${summary.high_priority_open} high-priority open tasks.`);
  if (!lines.length) lines.push("No urgent local tasks. Choose one small move that would make the day easier.");
  return lines;
}

export function TasksWorkspace({ backendStatus, onOpenBriefing }: TasksWorkspaceProps) {
  const [tasks, setTasks] = useState<LocalTask[]>([]);
  const [summary, setSummary] = useState<TaskSummary | null>(null);
  const [activeView, setActiveView] = useState<TaskView>("today");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<LocalTaskPriority>("normal");
  const [dueDate, setDueDate] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refreshTasks() {
    if (backendStatus !== "connected") return;
    setIsLoading(true);
    try {
      const [taskResponse, summaryResponse] = await Promise.all([
        listTasks({}),
        getTaskSummary(),
      ]);
      setTasks(taskResponse.tasks.filter((task) => task.status !== "archived"));
      setSummary(summaryResponse.summary);
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void refreshTasks();
  }, [backendStatus]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setIsSaving(true);
    setError(null);
    setMessage(null);
    try {
      const result = await createTask({
        title: title.trim(),
        description: description.trim(),
        priority,
        due_date: dueDate || null,
        tags: ["local", "tasks_workspace"],
        metadata: {
          source: "tasks_workspace",
          local_only: true,
        },
        mirror_to_obsidian: false,
      });
      setTitle("");
      setDescription("");
      setPriority("normal");
      setDueDate("");
      setMessage(`Created local task: ${result.task.title}`);
      await refreshTasks();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsSaving(false);
    }
  }

  async function patchTask(task: LocalTask, patch: Partial<LocalTask>) {
    setError(null);
    setMessage(null);
    try {
      const result = await updateTask(task.id, { ...patch, mirror_to_obsidian: false });
      setMessage(`Updated: ${result.task.title}`);
      await refreshTasks();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function markComplete(task: LocalTask) {
    setError(null);
    setMessage(null);
    try {
      const result = await completeTask(task.id);
      setMessage(`Completed: ${result.task.title}`);
      await refreshTasks();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function markOpen(task: LocalTask) {
    setError(null);
    setMessage(null);
    try {
      const result = await reopenTask(task.id);
      setMessage(`Reopened: ${result.task.title}`);
      await refreshTasks();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function archiveCompleted() {
    setError(null);
    setMessage(null);
    try {
      const result = await clearCompletedTasks();
      setMessage(`Archived ${result.archived_count} completed task${result.archived_count === 1 ? "" : "s"}.`);
      await refreshTasks();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function removeTask(task: LocalTask) {
    if (!window.confirm(`Delete "${task.title}" from local Zayn tasks?`)) return;
    setError(null);
    setMessage(null);
    try {
      await deleteTask(task.id);
      setMessage(`Deleted: ${task.title}`);
      await refreshTasks();
    } catch (err) {
      setError(messageOf(err));
    }
  }

  const visibleTasks = useMemo(
    () => tasks.filter((task) => taskMatchesView(task, activeView)),
    [activeView, tasks],
  );
  const plan = dayPlan(summary);

  return (
    <main className="tasks-workspace" aria-label="Tasks and day planning">
      <div className="tasks-workspace-scroll">
        <section className="tasks-hero">
          <div>
            <p className="home-kicker">Tasks</p>
            <h1>Local Follow-ups &amp; Day Planning</h1>
            <p>
              Capture commitments in Zayn's local task store. Calendar,
              Reminders, and notifications are future permissioned integrations.
            </p>
          </div>
          <button type="button" className="home-primary-action" onClick={onOpenBriefing}>
            Morning Briefing
          </button>
        </section>

        <section className="task-summary-grid" aria-label="Task summary">
          <article>
            <span>Open</span>
            <strong>{summary?.open ?? 0}</strong>
          </article>
          <article>
            <span>Due today</span>
            <strong>{summary?.due_today ?? 0}</strong>
          </article>
          <article>
            <span>Overdue</span>
            <strong>{summary?.overdue ?? 0}</strong>
          </article>
          <article>
            <span>Completed</span>
            <strong>{summary?.completed ?? 0}</strong>
          </article>
        </section>

        <section className="tasks-layout">
          <div className="tasks-main-column">
            <article className="tasks-card">
              <div className="home-card-head">
                <span>Capture</span>
                <small>Local only</small>
              </div>
              <form className="tasks-capture-form" onSubmit={handleCreate}>
                <label>
                  <span>Task</span>
                  <input
                    className="field"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="Add a local follow-up..."
                    disabled={isSaving || backendStatus !== "connected"}
                  />
                </label>
                <label>
                  <span>Notes</span>
                  <textarea
                    className="field"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="Optional context"
                    rows={3}
                    disabled={isSaving || backendStatus !== "connected"}
                  />
                </label>
                <div className="tasks-form-row">
                  <label>
                    <span>Priority</span>
                    <select
                      className="field"
                      value={priority}
                      onChange={(event) => setPriority(event.target.value as LocalTaskPriority)}
                      disabled={isSaving || backendStatus !== "connected"}
                    >
                      {PRIORITIES.map((item) => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Due</span>
                    <input
                      className="field"
                      type="date"
                      value={dueDate}
                      onChange={(event) => setDueDate(event.target.value)}
                      disabled={isSaving || backendStatus !== "connected"}
                    />
                  </label>
                  <button
                    type="submit"
                    className="home-primary-action"
                    disabled={isSaving || backendStatus !== "connected" || !title.trim()}
                  >
                    {isSaving ? "Saving..." : "Add task"}
                  </button>
                </div>
              </form>
            </article>

            <article className="tasks-card">
              <div className="home-card-head">
                <span>Local Tasks</span>
                <small>{isLoading ? "Loading" : `${visibleTasks.length} shown`}</small>
              </div>
              <div className="task-view-tabs" role="tablist" aria-label="Task views">
                {(["today", "open", "overdue", "completed"] as TaskView[]).map((view) => (
                  <button
                    key={view}
                    type="button"
                    className={activeView === view ? "active" : ""}
                    onClick={() => setActiveView(view)}
                  >
                    {view === "today" ? "Today" : view[0].toUpperCase() + view.slice(1)}
                  </button>
                ))}
              </div>

              {error && <div className="inline-error">{error}</div>}
              {message && <div className="inline-ok">{message}</div>}

              <div className="tasks-list">
                {visibleTasks.length === 0 ? (
                  <p className="list-empty">
                    {activeView === "today"
                      ? "No local tasks are due today."
                      : activeView === "overdue"
                        ? "No overdue local tasks."
                        : activeView === "completed"
                          ? "No completed local tasks yet."
                          : "No open local tasks yet."}
                  </p>
                ) : (
                  visibleTasks.map((task) => (
                    <article key={task.id} className={`tasks-list-card task-priority-${task.priority}`}>
                      <div>
                        <div className="task-title">{task.title}</div>
                        {task.description && <p>{task.description}</p>}
                        <div className="task-meta">
                          {task.kind === "follow_up" ? "Follow-up" : "Task"} · {task.priority}
                          {task.due_date ? ` · due ${formatDate(task.due_date) || task.due_date}` : ""}
                          {task.document_id ? " · document-linked" : ""}
                          {task.metadata?.active_project_id ? " · project-linked" : ""}
                        </div>
                      </div>
                      <div className="task-actions">
                        {task.status === "completed" ? (
                          <button type="button" onClick={() => void markOpen(task)}>Reopen</button>
                        ) : (
                          <button type="button" onClick={() => void markComplete(task)}>Complete</button>
                        )}
                        <button
                          type="button"
                          onClick={() => void patchTask(task, {
                            priority: task.priority === "high" ? "normal" : "high",
                          })}
                        >
                          {task.priority === "high" ? "Normal" : "Prioritize"}
                        </button>
                        <button type="button" onClick={() => void removeTask(task)}>
                          Delete
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>

              <div className="tasks-card-actions">
                <button type="button" onClick={() => void refreshTasks()}>
                  Refresh
                </button>
                <button type="button" onClick={() => void archiveCompleted()} disabled={!summary?.completed}>
                  Clear completed
                </button>
              </div>
            </article>
          </div>

          <aside className="tasks-side-column">
            <article className="tasks-card day-plan-card">
              <div className="home-card-head">
                <span>Plan My Day</span>
                <small>Local</small>
              </div>
              <h2>Suggested focus</h2>
              <ol>
                {plan.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ol>
              <p className="reader-muted">
                This plan uses local Zayn tasks only. It does not read Calendar,
                Reminders, Mail, browser history, or notifications.
              </p>
            </article>

            <article className="tasks-card">
              <div className="home-card-head">
                <span>Future Integrations</span>
                <small>Permissioned later</small>
              </div>
              <div className="future-action-list">
                <button type="button" disabled>Calendar event creation</button>
                <button type="button" disabled>Apple Reminders sync</button>
                <button type="button" disabled>System notifications</button>
              </div>
              <p className="reader-muted">
                These will require explicit permission, extracted details,
                confirmation, and visible success/failure reporting.
              </p>
            </article>
          </aside>
        </section>
      </div>
    </main>
  );
}
