import { useEffect, useMemo, useRef, useState } from "react";
import type { ActivityEvent, LocalTask, ObsidianSearchResult } from "../types";
import { getAppleCalendarEvents, getAppleReminders, getLearningTrace, listActivity, listTasks, searchObsidian } from "../api/client";
import { messageOf } from "../format";
import { TaskComposerModal } from "./TaskComposerModal";

interface CommandModalProps {
  documentId: string | null;
  onClose: () => void;
  onOpenBriefing: () => void;
  onOpenTasks: () => void;
  onOpenMissList: () => void;
  onOpenZayn: () => void;
  onContinueRecentDocument: () => void;
  onOpenSettings: () => void;
}

export function CommandModal({
  documentId,
  onClose,
  onOpenBriefing,
  onOpenTasks,
  onOpenMissList,
  onOpenZayn,
  onContinueRecentDocument,
  onOpenSettings,
}: CommandModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ObsidianSearchResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isTaskComposerOpen, setIsTaskComposerOpen] = useState(false);
  const [composerKind, setComposerKind] = useState<"task" | "follow_up">("task");
  const [isOpenLoopsOpen, setIsOpenLoopsOpen] = useState(false);
  const [openTasks, setOpenTasks] = useState<LocalTask[]>([]);
  const [weakPointCount, setWeakPointCount] = useState<number | null>(null);
  const [drillCount, setDrillCount] = useState<number | null>(null);
  const [activity, setActivity] = useState<ActivityEvent[]>([]);
  const [calendarPreview, setCalendarPreview] = useState<string | null>(null);
  const [remindersPreview, setRemindersPreview] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function loadOpenLoops() {
    setIsOpenLoopsOpen(true);
    setError(null);
    try {
      const tasks = await listTasks({ open_only: true });
      setOpenTasks(tasks.tasks);
      if (documentId) {
        const trace = await getLearningTrace(documentId);
        setWeakPointCount(trace.weak_points.filter((item) => item.status === "open").length);
        setDrillCount(trace.drill_items.filter((item) => item.status === "queued").length);
      } else {
        setWeakPointCount(null);
        setDrillCount(null);
      }
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function loadActivity() {
    setError(null);
    try {
      const res = await listActivity({ limit: 30 });
      setActivity(res.events);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function loadCalendarToday() {
    setError(null);
    try {
      const today = new Date();
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString();
      const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).toISOString();
      const res = await getAppleCalendarEvents(start, end);
      setCalendarPreview(res.events.length ? res.events.map((event) => event.title).slice(0, 5).join(", ") : "No events found today.");
    } catch (err) {
      setCalendarPreview(null);
      setError(messageOf(err));
    }
  }

  async function loadAppleReminders() {
    setError(null);
    try {
      const res = await getAppleReminders({ open_only: true });
      setRemindersPreview(res.reminders.length ? res.reminders.map((item) => item.title).slice(0, 5).join(", ") : "No open reminders found.");
    } catch (err) {
      setRemindersPreview(null);
      setError(messageOf(err));
    }
  }

  const commands = useMemo(() => [
    { id: "briefing", category: "Today", label: "Morning Briefing", detail: "Orient the day", run: onOpenBriefing },
    { id: "open-loops", category: "Today", label: "Open Loops", detail: "Tasks, follow-ups, weak points", run: loadOpenLoops },
    { id: "calendar-today", category: "Today", label: "What's on my calendar today?", detail: "Read Apple Calendar", run: loadCalendarToday },
    { id: "apple-reminders", category: "Today", label: "Show Apple Reminders", detail: "Read open reminders", run: loadAppleReminders },
    { id: "activity", category: "Today", label: "Activity History", detail: "What Zayn did recently", run: loadActivity },
    { id: "create-task", category: "Capture", label: "Create Task", detail: "Capture a local task", run: () => { setComposerKind("task"); setIsTaskComposerOpen(true); } },
    { id: "create-follow-up", category: "Capture", label: "Create Follow-up", detail: "Capture a local follow-up", run: () => { setComposerKind("follow_up"); setIsTaskComposerOpen(true); } },
    { id: "create-reminder", category: "Capture", label: "Create Apple Reminder", detail: "Ask Zayn to prepare a confirmed reminder", run: () => { setQuery("Remind me to "); onOpenZayn(); } },
    { id: "create-event", category: "Capture", label: "Create Calendar Event", detail: "Ask Zayn to prepare a confirmed event", run: () => { setQuery("Schedule "); onOpenZayn(); } },
    { id: "search", category: "Search", label: "Search Obsidian", detail: "Use the search box below", run: () => inputRef.current?.focus() },
    { id: "tasks", category: "Workspace", label: "Open Tasks", detail: "Show local tasks", run: onOpenTasks },
    { id: "miss-list", category: "Learning", label: "Review Weak Points", detail: "Open Miss List", run: onOpenMissList },
    { id: "ask", category: "Document", label: "Ask Zayn", detail: "Open assistant drawer", run: onOpenZayn },
    { id: "recent", category: "Document", label: "Continue Recent Document", detail: "Open newest document", run: onContinueRecentDocument },
    { id: "settings", category: "Settings", label: "Open Settings", detail: "Voice, LLM, profiles", run: onOpenSettings },
  ], [onOpenBriefing, onOpenTasks, onOpenMissList, onOpenZayn, onContinueRecentDocument, onOpenSettings]);

  const filteredCommands = commands.filter((command) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return `${command.label} ${command.detail} ${command.category}`.toLowerCase().includes(needle);
  });

  async function runSearch() {
    if (!query.trim()) return;
    setIsSearching(true);
    setError(null);
    try {
      const res = await searchObsidian(query, 10);
      setResults(res.results);
    } catch (err) {
      setError(messageOf(err));
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  }

  return (
    <div className="modal-scrim" role="presentation">
      <section className="modal command-modal" role="dialog" aria-modal="true" aria-label="Zayn Command">
        <header className="modal-head">
          <div>
            <div className="modal-title">Zayn Command</div>
            <div className="document-tool-subtitle">Briefing, tasks, and local vault search</div>
          </div>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="modal-body command-body">
          <input
            ref={inputRef}
            className="field command-palette-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search commands or Obsidian notes..."
          />
          <div className="command-list" role="listbox" aria-label="Zayn commands">
            {filteredCommands.map((command) => (
              <button key={command.id} type="button" className="command-row" onClick={command.run}>
                <span className="command-category">{command.category}</span>
                <span className="command-label">{command.label}</span>
                <span className="command-detail">{command.detail}</span>
              </button>
            ))}
          </div>
          <div className="search-form command-search">
            <input
              className="field"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void runSearch();
              }}
              placeholder="Search Obsidian notes..."
            />
            <button type="button" className="btn btn-accent" onClick={runSearch} disabled={isSearching || !query.trim()}>
              {isSearching ? "Searching..." : "Search"}
            </button>
          </div>
          {error && <div className="inline-error">{error}</div>}
          {isOpenLoopsOpen && (
            <section className="open-loops-card">
              <div className="thread-memory-title">Open Loops</div>
              <div className="briefing-section">
                <h3>Tasks and follow-ups</h3>
                <ul>
                  {openTasks.slice(0, 8).map((task) => (
                    <li key={task.id}>{task.title} · {task.priority}</li>
                  ))}
                  {openTasks.length === 0 && <li>No open local tasks.</li>}
                </ul>
              </div>
              <div className="tool-trace-grid">
                <span>Open weak points</span>
                <strong>{weakPointCount ?? "Select a document"}</strong>
                <span>Queued drills</span>
                <strong>{drillCount ?? "Select a document"}</strong>
              </div>
            </section>
          )}
          {(calendarPreview || remindersPreview) && (
            <section className="open-loops-card">
              <div className="thread-memory-title">Apple Context</div>
              {calendarPreview && <p className="ws-note">Calendar: {calendarPreview}</p>}
              {remindersPreview && <p className="ws-note">Reminders: {remindersPreview}</p>}
            </section>
          )}
          {activity.length > 0 && (
            <section className="open-loops-card">
              <div className="thread-memory-title">Activity History</div>
              <div className="activity-list">
                {activity.map((event) => (
                  <article key={event.id} className="activity-row">
                    <span>{event.title}</span>
                    <small>{event.type} · {event.status} · {event.created_at}</small>
                  </article>
                ))}
              </div>
            </section>
          )}
          <div className="vault-results">
            {results.length === 0 && !error ? (
              <p className="list-empty">Search your configured Obsidian vault by keyword.</p>
            ) : (
              results.map((result) => (
                <article key={result.path} className="vault-result">
                  <div className="vault-result-title">{result.title}</div>
                  <div className="vault-result-path">{result.relative_path ?? result.path}</div>
                  <p>{result.snippet}</p>
                  <div className="briefing-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => navigator.clipboard.writeText(result.relative_path ?? result.path)}
                    >
                      Copy path
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={onOpenZayn}
                    >
                      Ask Zayn
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      </section>
      {isTaskComposerOpen && (
        <TaskComposerModal
          title="Create Task"
          initial={{
            kind: composerKind,
            priority: "normal",
            document_id: documentId,
            tags: documentId ? ["document", "from_command"] : ["global", "from_command"],
          }}
          onClose={() => setIsTaskComposerOpen(false)}
        />
      )}
    </div>
  );
}
