import { useEffect, useMemo, useState } from "react";
import {
  getModelRolesStatus,
  getTaskSummary,
  getTtsStatus,
  listProjects,
  listTasks,
} from "../api/client";
import { createContextSnapshot } from "../assistant/contextSnapshot";
import { useZaynCommandController } from "../assistant/useZaynCommandController";
import type { SettingsTarget } from "../assistant/actionTypes";
import { formatDate, messageOf, prettyTitle } from "../format";
import type {
  AssistantStatusResponse,
  BackendStatus,
  DocumentSummary,
  LocalTask,
  ModelRolesStatusResponse,
  ReaderSelection,
  Segment,
  TaskSummary,
  KnowledgeCaptureSource,
  TtsStatusResponse,
  ZaynProject,
} from "../types";
import type { PlaybackController } from "../usePlayback";
import { ActionResultStack } from "./ActionResultStack";
import { AskZaynInput } from "./AskZaynInput";

interface HomeCommandCenterProps {
  backendStatus: BackendStatus;
  documents: DocumentSummary[];
  segments?: import("../types").Segment[];
  selectedDocument: DocumentSummary | null;
  selectedReaderContext: ReaderSelection | null;
  activeProject: ZaynProject | null;
  playback: PlaybackController;
  assistantStatus: AssistantStatusResponse | null;
  onOpenReader: () => void;
  onOpenDocument: (documentId: string) => void;
  onOpenProjects: () => void;
  onOpenNotes: () => void;
  onOpenTasks: () => void;
  onOpenSettings: (target?: SettingsTarget) => void;
  onOpenCommand: () => void;
  onOpenBookmarks: () => void;
  onOpenBriefing: () => void;
  onOpenZayn: () => void;
  onImportText: () => void;
  onAskDocumentAction: (question: string) => Promise<string>;
  onPrepareKnowledgeCapture: (source: KnowledgeCaptureSource) => void;
}

function backendLabel(status: BackendStatus): string {
  if (status === "connected") return "Local engine ready";
  if (status === "starting") return "Starting local engine";
  if (status === "checking") return "Checking local engine";
  if (status === "offline") return "Local engine offline";
  return "Local engine needs attention";
}

function documentMeta(document: DocumentSummary): string {
  const kind = document.source_kind === "text" ? "Text" : "PDF";
  const count =
    document.source_kind === "text"
      ? `${document.segment_count} segments`
      : `${document.page_count} pages`;
  return `${kind} · ${count}`;
}

export function HomeCommandCenter({
  backendStatus,
  documents,
  segments = [],
  selectedDocument,
  selectedReaderContext,
  activeProject,
  playback,
  assistantStatus,
  onOpenReader,
  onOpenDocument,
  onOpenProjects,
  onOpenNotes,
  onOpenTasks,
  onOpenSettings,
  onOpenCommand,
  onOpenBookmarks,
  onOpenBriefing,
  onOpenZayn,
  onImportText,
  onAskDocumentAction,
  onPrepareKnowledgeCapture,
}: HomeCommandCenterProps) {
  const [askText, setAskText] = useState("");
  const [projects, setProjects] = useState<ZaynProject[]>([]);
  const [tasks, setTasks] = useState<LocalTask[]>([]);
  const [taskSummary, setTaskSummary] = useState<TaskSummary | null>(null);
  const [modelRolesStatus, setModelRolesStatus] =
    useState<ModelRolesStatusResponse | null>(null);
  const [voiceStatus, setVoiceStatus] = useState<TtsStatusResponse | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  async function loadHomeContext(cancelled = false) {
      try {
        const [
          projectResponse,
          taskResponse,
          taskSummaryResponse,
          modelResponse,
          voiceResponse,
        ] = await Promise.all([
          listProjects(),
          listTasks({ open_only: true }),
          getTaskSummary(),
          getModelRolesStatus(),
          getTtsStatus(),
        ]);
        if (cancelled) return;
        setProjects(projectResponse.projects);
        setTasks(taskResponse.tasks);
        setTaskSummary(taskSummaryResponse.summary);
        setModelRolesStatus(modelResponse);
        setVoiceStatus(voiceResponse);
        setSummaryError(null);
      } catch (error) {
        if (!cancelled) setSummaryError(messageOf(error));
      }
  }

  useEffect(() => {
    if (backendStatus !== "connected") return;
    let cancelled = false;

    async function load() {
      await loadHomeContext(cancelled);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [backendStatus]);

  const recentDocument = selectedDocument ?? documents[0] ?? null;
  const recentProject = useMemo(
    () =>
      activeProject ??
      projects.find((project) => project.status === "active") ??
      projects[0] ??
      null,
    [activeProject, projects],
  );
  const openTasks = tasks.filter(
    (task) => task.status === "open" || task.status === "in_progress",
  );
  const highPriorityTasks = openTasks.filter((task) => task.priority === "high");
  const nextTask = taskSummary?.next_tasks[0] ?? openTasks[0] ?? null;
  const seriousRole = modelRolesStatus?.roles.find(
    (role) => role.role === "serious_reasoning",
  );
  const fastRole = modelRolesStatus?.roles.find(
    (role) => role.role === "fast_routing",
  );
  const brainReady = Boolean(seriousRole?.configured && fastRole?.configured);
  const brainStatusLabel = modelRolesStatus
    ? brainReady
      ? "DeepSeek Pro + Flash ready"
      : "Add DeepSeek key"
    : "Checking brain";
  const voiceReady = Boolean(
    voiceStatus?.tts_provider === "azure_speech" &&
      voiceStatus.azure_speech?.configured &&
      voiceStatus.azure_speech?.sdk_available,
  );
  const voiceStatusLabel = voiceStatus
    ? voiceReady
      ? "Microsoft TTS ready"
      : "Add Microsoft TTS key"
    : "Checking voice";

  const commandController = useZaynCommandController({
    sourceLabel: "typed_home",
    buildContextSnapshot: () => {
    const activeSeg = segments.find((s: Segment) => s.id === playback.activeSegmentId);
      return createContextSnapshot({
        activeSurface: "home",
        document: selectedDocument,
        selectedContext: selectedReaderContext,
        activeSegmentId: playback.activeSegmentId,
        activeSegmentText: activeSeg?.clean_tts_text ?? activeSeg?.original_text ?? null,
        activeSegmentIndex: playback.activeIndex >= 0 ? playback.activeIndex : null,
        activeProject: recentProject,
        playback,
        assistantStatus,
        taskContext: {
          openTaskCount: taskSummary?.open ?? openTasks.length,
          dueTodayTaskCount: taskSummary?.due_today ?? null,
          overdueTaskCount: taskSummary?.overdue ?? null,
          nextTaskTitle: nextTask?.title ?? null,
        },
      });
    },
    navigateToSurface: (surface) => {
      if (surface === "home") return;
      if (surface === "reader") onOpenReader();
      if (surface === "projects") onOpenProjects();
      if (surface === "notes") onOpenNotes();
      if (surface === "tasks") onOpenTasks();
    },
    openSettingsSection: onOpenSettings,
    openTextImport: onImportText,
    openBriefing: onOpenBriefing,
    askDocumentAction: onAskDocumentAction,
    onPrepareKnowledgeCapture,
    onLocalTasksChanged: () => loadHomeContext(),
  });

  function submitAsk(commandOverride?: string) {
    const trimmed = (commandOverride ?? askText).trim();
    if (!trimmed) return;
    commandController.submitCommand(trimmed);
  }

  return (
    <main className="home-command-center" aria-label="Zayn Home">
      <div className="home-scroll">
        <section className="home-hero">
          <div className="home-status-line">
            <span className={`home-status-dot home-status-${backendStatus}`} />
            <span>{backendLabel(backendStatus)}</span>
          </div>
          <div className="home-hero-copy">
            <p className="home-kicker">Personal assistant OS</p>
            <h1>What should Zayn help with?</h1>
            <p>
              Start from the assistant, then move into reading, projects,
              notes, tasks, or settings when the work needs a surface.
            </p>
          </div>

          <AskZaynInput
            value={askText}
            onChange={(value) => {
              setAskText(value);
              commandController.clearResults();
            }}
            onSubmit={submitAsk}
          />

          <div className="home-capability-strip" aria-label="Brain and voice status">
            <button type="button" onClick={() => onOpenSettings("models")}>
              <span>Brain</span>
              <strong>{brainStatusLabel}</strong>
            </button>
            <button type="button" onClick={() => onOpenSettings("voice")}>
              <span>Voice</span>
              <strong>{voiceStatusLabel}</strong>
            </button>
            <button type="button" onClick={() => onOpenCommand()}>
              <span>Fallback</span>
              <strong>Deterministic routing active</strong>
            </button>
          </div>

          {commandController.result && (
            <div className="home-command-preview" role="status" aria-live="polite">
              <ActionResultStack
                result={commandController.result}
                onExecute={(action) => void commandController.executeAction(action)}
                onCancel={commandController.cancelAction}
              />
              <div className="home-preview-actions">
                <button type="button" onClick={onOpenCommand}>
                  Open command palette
                </button>
                <button type="button" onClick={() => onOpenSettings()}>
                  Check settings
                </button>
              </div>
            </div>
          )}
        </section>

        {summaryError && (
          <div className="home-inline-note" role="status">
            Home summaries are limited right now: {summaryError}
          </div>
        )}

        <section className="home-card-grid" aria-label="Home context">
          <article className="home-card home-card-large">
            <div className="home-card-head">
              <span>Reader</span>
              <small>{recentDocument ? documentMeta(recentDocument) : "No document open"}</small>
            </div>
            <h2>
              {recentDocument
                ? prettyTitle(recentDocument.original_filename)
                : "Open a source when you are ready"}
            </h2>
            <p>
              {recentDocument
                ? `Last added ${formatDate(recentDocument.created_at) || "recently"}. Reader, selection, filters, TTS, and document chat stay available.`
                : "Import a PDF or paste text, then Zayn can explain passages, read aloud, and turn useful answers into previewed notes."}
            </p>
            <div className="home-card-actions">
              {recentDocument ? (
                <button
                  type="button"
                  className="home-primary-action"
                  onClick={() => onOpenDocument(recentDocument.document_id)}
                >
                  Continue reading
                </button>
              ) : (
                <button type="button" className="home-primary-action" onClick={onOpenReader}>
                  Open reader
                </button>
              )}
              <button type="button" onClick={onOpenReader}>
                Import document
              </button>
              <button type="button" onClick={onOpenBookmarks}>
                Saved passages
              </button>
            </div>
          </article>

          <article className="home-card">
            <div className="home-card-head">
              <span>Projects</span>
              <small>{projects.length ? `${projects.length} workspace${projects.length === 1 ? "" : "s"}` : "No active project"}</small>
            </div>
            <h2>{recentProject ? recentProject.title : "Research workspaces"}</h2>
            <p>
              {recentProject
                ? recentProject.active_question || "Project Chat, source roles, Project Map, and memory proposals remain in Projects."
                : "Create a project when a document becomes a longer research thread."}
            </p>
            <button type="button" onClick={onOpenProjects}>
              Open projects
            </button>
          </article>

          <article className="home-card">
            <div className="home-card-head">
              <span>Tasks / Day</span>
              <small>{taskSummary ? `${taskSummary.open} open` : `${openTasks.length} open`}</small>
            </div>
            <h2>
              {taskSummary?.overdue
                ? `${taskSummary.overdue} overdue`
                : taskSummary?.due_today
                  ? `${taskSummary.due_today} due today`
                  : highPriorityTasks.length
                    ? `${highPriorityTasks.length} high priority`
                    : nextTask?.title ?? "No urgent tasks"}
            </h2>
            <p>
              Local tasks are live now. Calendar, Reminders, and notifications
              remain future permissioned actions.
            </p>
            <div className="home-card-actions">
              <button type="button" onClick={onOpenTasks}>
                Open tasks
              </button>
              <button type="button" onClick={() => {
                const command = "Plan my day";
                setAskText(command);
                submitAsk(command);
              }}>
                Plan my day
              </button>
            </div>
          </article>

          <article className="home-card">
            <div className="home-card-head">
              <span>Morning Briefing</span>
              <small>Plan</small>
            </div>
            <h2>Orient the day</h2>
            <p>
              Morning Briefing now belongs in Home: use it when you want Zayn
              to gather tasks, recent work, and the next useful move.
            </p>
            <button type="button" onClick={onOpenBriefing}>
              Open briefing
            </button>
          </article>

          <article className="home-card">
            <div className="home-card-head">
              <span>Voice / TTS</span>
              <small>{voiceStatusLabel}</small>
            </div>
            <h2>{voiceReady ? "Microsoft TTS is primary" : "Voice setup needed"}</h2>
            <p>
              TTS stays tied to visible text and explicit actions. No
              microphone or push-to-talk is enabled in this phase.
            </p>
            <button type="button" onClick={() => onOpenSettings("voice")}>
              Voice settings
            </button>
          </article>

          <article className="home-card">
            <div className="home-card-head">
              <span>Notes / Obsidian</span>
              <small>Preview/apply</small>
            </div>
            <h2>Knowledge stays inspectable</h2>
            <p>
              Source notes, project syntheses, and universal notes should be
              previewed before any vault write.
            </p>
            <button type="button" onClick={onOpenNotes}>
              Open notes
            </button>
          </article>

          <article className="home-card">
            <div className="home-card-head">
              <span>Search / Saved</span>
              <small>Notes · passages</small>
            </div>
            <h2>Find what Zayn already knows</h2>
            <p>
              Command search and saved passages are available from Home and
              Reader without living permanently in the sidebar.
            </p>
            <div className="home-card-actions">
              <button type="button" onClick={onOpenCommand}>
                Search notes
              </button>
              <button type="button" onClick={onOpenBookmarks}>
                Saved passages
              </button>
            </div>
          </article>

          <article className="home-card">
            <div className="home-card-head">
              <span>Assistant</span>
              <small>{brainStatusLabel}</small>
            </div>
            <h2>{brainReady ? "Brain roles are ready" : "Brain needs a key"}</h2>
            <p>
              DeepSeek Pro handles serious reasoning. DeepSeek Flash is the
              fast helper. Deterministic routing remains the fallback.
            </p>
            <div className="home-card-actions">
              <button type="button" onClick={onOpenZayn} disabled={!selectedDocument}>
                Open drawer
              </button>
              <button type="button" onClick={() => onOpenSettings("models")}>
                Brain settings
              </button>
            </div>
          </article>
        </section>

        <section className="home-safe-actions" aria-label="Safe next actions">
          <div>
            <p className="home-kicker">Safe next actions</p>
            <h2>Choose a workspace</h2>
          </div>
          <div className="home-action-strip">
            <button type="button" onClick={onOpenReader}>Reader</button>
            <button type="button" onClick={onOpenProjects}>Projects</button>
            <button type="button" onClick={onOpenNotes}>Notes</button>
            <button type="button" onClick={onOpenTasks}>Tasks</button>
            <button type="button" onClick={onOpenBriefing}>Plan my day</button>
            <button type="button" onClick={() => onOpenSettings()}>Settings</button>
          </div>
        </section>
      </div>
    </main>
  );
}
