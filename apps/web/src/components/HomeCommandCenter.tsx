import { useEffect, useMemo, useState } from "react";
import {
  getSettings,
  getModelRolesStatus,
  getTaskSummary,
  getTtsStatus,
  getVoiceStatus,
  getWakeStatus,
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
  LocalSettings,
  LocalTask,
  ModelRolesStatusResponse,
  ReaderSelection,
  Segment,
  TaskSummary,
  KnowledgeCaptureSource,
  TtsStatusResponse,
  VoiceStatusResponse,
  WakeStatusResponse,
  ZaynProject,
} from "../types";
import type { PlaybackController } from "../usePlayback";
import { ActionResultStack } from "./ActionResultStack";
import { AskZaynInput } from "./AskZaynInput";
import { VoicePushToTalkButton } from "./VoicePushToTalkButton";
import { useVoicePresenceSpeech } from "../voice/useVoicePresenceSpeech";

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
  const [voiceInputStatus, setVoiceInputStatus] = useState<VoiceStatusResponse | null>(null);
  const [wakeStatus, setWakeStatus] = useState<WakeStatusResponse | null>(null);
  const [settings, setSettings] = useState<LocalSettings | null>(null);
  const [micPermissionStatus, setMicPermissionStatus] = useState<"unknown" | "granted" | "denied" | "unavailable">("unknown");
  const [voiceSetupMessage, setVoiceSetupMessage] = useState<string | null>(null);
  const [speechFeedbackStatus, setSpeechFeedbackStatus] = useState<"off" | "ready" | "speaking" | "error">("off");
  const [pttLifecycleStatus, setPttLifecycleStatus] = useState<{
    stage: string;
    message: string;
    transcriptPreview?: string;
  } | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const speech = useVoicePresenceSpeech({
    onSpeechStart: () => setSpeechFeedbackStatus("speaking"),
    onSpeechEnd: () => setSpeechFeedbackStatus("ready"),
    onSpeechInterrupted: () => setSpeechFeedbackStatus("ready"),
    onError: (error) => {
      setSpeechFeedbackStatus("error");
      setVoiceSetupMessage(`Speech feedback failed: ${messageOf(error)}`);
    },
  });

  async function loadHomeContext(cancelled = false) {
      try {
        const [
          projectResponse,
          taskResponse,
          taskSummaryResponse,
          modelResponse,
          voiceResponse,
          voiceInputResponse,
          wakeResponse,
          settingsResponse,
        ] = await Promise.all([
          listProjects(),
          listTasks({ open_only: true }),
          getTaskSummary(),
          getModelRolesStatus(),
          getTtsStatus(),
          getVoiceStatus(),
          getWakeStatus(),
          getSettings(),
        ]);
        if (cancelled) return;
        setProjects(projectResponse.projects);
        setTasks(taskResponse.tasks);
        setTaskSummary(taskSummaryResponse.summary);
        setModelRolesStatus(modelResponse);
        setVoiceStatus(voiceResponse);
        setVoiceInputStatus(voiceInputResponse);
        setWakeStatus(wakeResponse);
        setSettings(settingsResponse);
        setSpeechFeedbackStatus(settingsResponse.voice_presence?.spoken_feedback_enabled === false ? "off" : "ready");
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
  const transcriptionReady = voiceInputStatus?.configured === true && voiceInputStatus.supports_transcription === true;
  const transcriptionLabel = voiceInputStatus
    ? transcriptionReady
      ? `${voiceInputStatus.provider_label} ready`
      : voiceInputStatus.user_message || "Transcription setup required"
    : "Checking transcription";
  const activeWakeProvider = wakeStatus?.wake_provider ?? settings?.voice_presence?.wake_provider ?? "manual_test";
  const providerStatus = wakeStatus?.providers?.[activeWakeProvider] ?? wakeStatus?.openwakeword ?? null;
  const wakeEnabled = settings?.voice_presence?.mode === "in_app_wake" && settings?.voice_presence?.enabled === true;
  const wakeReady = Boolean(wakeEnabled && providerStatus?.ready && providerStatus?.listening);
  const wakeMissingReason = !wakeEnabled
    ? "Wake word off"
    : providerStatus?.ready
      ? providerStatus?.listening ? "Ready" : "Worker stopped"
      : providerStatus?.message || "Setup required";
  const wakeLabel = wakeReady
    ? `Wake phrase ready: ${providerStatus?.model_label || settings?.voice_presence?.wake_phrase || "Hey Zayn"}`
    : `Hey Zayn setup required: ${wakeMissingReason}`;
  const spokenFeedbackOn = settings?.voice_presence?.spoken_feedback_enabled !== false;
  const spokenFeedbackLabel = !spokenFeedbackOn
    ? "Spoken feedback off"
    : speechFeedbackStatus === "speaking"
      ? "Speaking"
      : speechFeedbackStatus === "error"
        ? "Speech output error"
        : voiceReady
          ? "Spoken feedback on"
          : "Speech output setup required";

  async function requestMicPermission() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicPermissionStatus("unavailable");
      setVoiceSetupMessage("Microphone permission is unavailable in this WebView.");
      return;
    }
    setVoiceSetupMessage("Requesting microphone permission...");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setMicPermissionStatus("granted");
      setVoiceSetupMessage("Microphone permission granted. Audio is captured only when you press Talk or enable wake listening.");
    } catch (error) {
      setMicPermissionStatus("denied");
      setVoiceSetupMessage(`Microphone permission needed: ${messageOf(error)}`);
    }
  }

  async function setupVoice() {
    setVoiceSetupMessage("Checking microphone, transcription, speech output, and wake readiness...");
    await requestMicPermission();
    await loadHomeContext();
  }

  async function testTranscriptionReadiness() {
    await loadHomeContext();
    setVoiceSetupMessage(
      transcriptionReady
        ? "Transcription is ready. Press Talk to capture audio when you choose."
        : transcriptionLabel,
    );
  }

  async function testSpeechOutput() {
    if (!spokenFeedbackOn) {
      setVoiceSetupMessage("Spoken feedback is off in Voice settings.");
      return;
    }
    try {
      await speech.speakText("Zayn speech output is ready.");
      setVoiceSetupMessage("Speech output test completed.");
    } catch (error) {
      setVoiceSetupMessage(`Speech output test failed: ${messageOf(error)}`);
    }
  }

  function resetVoiceState() {
    speech.stopSpeaking({ interrupted: true });
    commandController.clearResults();
    setVoiceSetupMessage("Voice state reset. Pending speech and visible command results were cleared.");
  }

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
    onActionResult: (action) => {
      if (!spokenFeedbackOn) {
        setSpeechFeedbackStatus("off");
        return;
      }
      if (!voiceReady) {
        setSpeechFeedbackStatus("error");
        setVoiceSetupMessage("Spoken feedback is on, but speech output is not ready. Open Voice settings or run Test speech output.");
        return;
      }
      setSpeechFeedbackStatus("speaking");
      speech.speakActionResultSummary(action)
        .then(() => setSpeechFeedbackStatus("ready"))
        .catch((error) => {
          setSpeechFeedbackStatus("error");
          setVoiceSetupMessage(`Spoken feedback failed: ${messageOf(error)}`);
        });
    },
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

          <div className="home-voice-setup-card" aria-label="Zayn voice readiness">
            <div className="home-voice-setup-head">
              <div>
                <span>Voice readiness</span>
                <strong>Set up Zayn Voice</strong>
              </div>
              <button type="button" onClick={() => onOpenSettings("voice")}>
                Voice settings
              </button>
            </div>
            <div className="home-voice-readiness-grid">
              <div>
                <span>Microphone</span>
                <strong>{micPermissionStatus === "unknown" ? "Check permission" : micPermissionStatus}</strong>
              </div>
              <div>
                <span>Transcription</span>
                <strong>{transcriptionLabel}</strong>
              </div>
              <div>
                <span>Speech output</span>
                <strong>{voiceReady ? "Ready" : "Setup required"}</strong>
              </div>
              <div>
                <span>Hey Zayn</span>
                <strong>{wakeLabel}</strong>
              </div>
            </div>
            <p>
              Zayn needs microphone access for Talk and Hey Zayn. Audio is only captured when you press Talk or enable wake listening.
            </p>
            {voiceSetupMessage && <small>{voiceSetupMessage}</small>}
            <div className="home-voice-setup-actions">
              <button type="button" onClick={setupVoice}>
                Set up voice
              </button>
              <button type="button" onClick={requestMicPermission}>
                Test mic permission
              </button>
              <button type="button" onClick={testTranscriptionReadiness}>
                Test transcription
              </button>
              <button type="button" onClick={testSpeechOutput}>
                Test speech output
              </button>
              <button type="button" onClick={() => onOpenSettings("voice")}>
                Open Voice Settings
              </button>
              <button type="button" onClick={resetVoiceState}>
                Reset voice state
              </button>
              <button type="button" onClick={() => setVoiceSetupMessage("Voice setup hidden for now. You can reopen it from Voice settings.")}>
                Skip for now
              </button>
            </div>
          </div>

          <div className="home-voice-command-row">
            <VoicePushToTalkButton
              activeSurface="home"
              contextSnapshot={commandController.result?.actions[0]?.contextSnapshot ?? createContextSnapshot({
                activeSurface: "home",
                document: selectedDocument,
                selectedContext: selectedReaderContext,
                activeSegmentId: playback.activeSegmentId,
                activeSegmentText: null,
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
              })}
              onTranscriptSubmit={submitAsk}
              onOpenVoiceSettings={() => onOpenSettings("voice")}
              onLifecycleStatus={setPttLifecycleStatus}
            />
            <div className="home-command-lifecycle" role="status" aria-live="polite">
              <span>Command lifecycle</span>
              <strong>{commandController.commandLifecycle?.stage.replace(/_/g, " ") ?? pttLifecycleStatus?.stage?.replace(/_/g, " ") ?? "idle"}</strong>
              {(commandController.commandLifecycle?.transcriptPreview || pttLifecycleStatus?.transcriptPreview) && (
                <small>Heard: "{commandController.commandLifecycle?.transcriptPreview ?? pttLifecycleStatus?.transcriptPreview}"</small>
              )}
              {!commandController.commandLifecycle && pttLifecycleStatus?.message && (
                <small>{pttLifecycleStatus.message}</small>
              )}
              {commandController.commandLifecycle?.routeLabel && (
                <small>Route: {commandController.commandLifecycle.routeLabel} · {commandController.commandLifecycle.confidence ?? "unknown"} confidence</small>
              )}
              <small>Spoken feedback: {spokenFeedbackLabel}</small>
              <div className="home-command-lifecycle-actions">
                <button type="button" onClick={() => speech.stopSpeaking({ interrupted: true })}>
                  Stop speaking
                </button>
                <button type="button" onClick={resetVoiceState}>
                  Reset
                </button>
              </div>
            </div>
          </div>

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
              <div className="home-command-preview-head">
                <div>
                  <span>Latest Ask Zayn result</span>
                  <strong>{commandController.commandLifecycle?.stage.replace(/_/g, " ") ?? "complete"}</strong>
                </div>
                <button type="button" onClick={commandController.clearResults}>
                  Clear
                </button>
              </div>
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
