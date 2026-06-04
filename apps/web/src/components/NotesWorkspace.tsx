import { useEffect, useMemo, useState } from "react";
import {
  applyKnowledgeWeave,
  getKnowledgeWeaveHistory,
  getSettings,
  previewKnowledgeWeave,
} from "../api/client";
import {
  buildKnowledgeWeaveRequest,
  defaultDestinationForCapture,
  destinationLabel,
  destinationsForCapture,
} from "../assistant/knowledgeCapture";
import { messageOf } from "../format";
import type {
  KnowledgeCaptureSource,
  KnowledgeWeaveApplyResponse,
  KnowledgeWeaveHistoryItem,
  KnowledgeWeavePreviewResponse,
  LocalSettings,
  ObsidianNoteDestinationId,
} from "../types";
import { ObsidianDestinationChooser } from "./ObsidianDestinationChooser";
import { ObsidianPreviewCard } from "./ObsidianPreviewCard";

interface NotesWorkspaceProps {
  pendingCapture: KnowledgeCaptureSource | null;
  onClearPendingCapture: () => void;
  onOpenReader: () => void;
  onOpenProjects: () => void;
  onOpenSettings: () => void;
}

function vaultStatusLabel(settings: LocalSettings | null): string {
  if (!settings) return "Checking";
  if (!settings.exports.write_to_obsidian) return "Preview-only mode";
  if (!settings.exports.obsidian_vault_path) return "Vault missing";
  return "Vault connected";
}

function formatHistoryDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "recently";
  return date.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function NotesWorkspace({
  pendingCapture,
  onClearPendingCapture,
  onOpenReader,
  onOpenProjects,
  onOpenSettings,
}: NotesWorkspaceProps) {
  const [settings, setSettings] = useState<LocalSettings | null>(null);
  const [history, setHistory] = useState<KnowledgeWeaveHistoryItem[]>([]);
  const [selectedDestination, setSelectedDestination] = useState<ObsidianNoteDestinationId>(
    defaultDestinationForCapture(pendingCapture),
  );
  const [preview, setPreview] = useState<KnowledgeWeavePreviewResponse | null>(null);
  const [applyResult, setApplyResult] = useState<KnowledgeWeaveApplyResponse | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [nextSettings, nextHistory] = await Promise.all([
          getSettings(),
          getKnowledgeWeaveHistory(12),
        ]);
        if (cancelled) return;
        setSettings(nextSettings);
        setHistory(nextHistory.items);
      } catch (err) {
        if (!cancelled) setError(messageOf(err));
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setSelectedDestination(defaultDestinationForCapture(pendingCapture));
    setPreview(null);
    setApplyResult(null);
    setError(null);
  }, [pendingCapture]);

  const destinations = useMemo(() => destinationsForCapture(pendingCapture), [pendingCapture]);
  const selectedDestinationAvailable =
    destinations.find((item) => item.id === selectedDestination)?.available ?? false;

  async function refreshHistory() {
    try {
      const nextHistory = await getKnowledgeWeaveHistory(12);
      setHistory(nextHistory.items);
    } catch {
      // History is helpful, but failure should not block note review.
    }
  }

  async function generatePreview() {
    if (!pendingCapture) return;
    if (!selectedDestinationAvailable) {
      setError("Choose an available destination before generating a preview.");
      return;
    }
    setIsPreviewLoading(true);
    setError(null);
    setApplyResult(null);
    try {
      const response = await previewKnowledgeWeave(
        buildKnowledgeWeaveRequest(pendingCapture, selectedDestination),
      );
      setPreview(response);
      await refreshHistory();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsPreviewLoading(false);
    }
  }

  async function applyPreview(mode: "create_note" | "queue_only") {
    if (!preview) return;
    setIsApplying(true);
    setError(null);
    try {
      const response = await applyKnowledgeWeave(preview.plan_id, mode);
      setApplyResult(response);
      await refreshHistory();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsApplying(false);
    }
  }

  async function copyMarkdown() {
    if (!preview?.markdown) return;
    try {
      await navigator.clipboard.writeText(preview.markdown);
    } catch {
      setError("Could not copy markdown from this browser context.");
    }
  }

  return (
    <main className="notes-workspace" aria-label="Notes and Obsidian Preview">
      <section className="notes-side-panel">
        <div className="reader-workspace-head">
          <p className="home-kicker">Notes</p>
          <h1>Obsidian Preview</h1>
          <p>
            Turn reading, project, and task outputs into reviewed notes. Zayn
            never writes to Obsidian without confirmation.
          </p>
        </div>

        <article className="reader-workspace-card">
          <div className="home-card-head">
            <span>Vault Status</span>
            <small>{vaultStatusLabel(settings)}</small>
          </div>
          <h2>{settings?.exports.obsidian_vault_path ? "Configured vault" : "Choose a vault"}</h2>
          <p className="reader-muted">
            {settings?.exports.obsidian_vault_path
              ? settings.exports.obsidian_vault_path
              : "Open Obsidian settings to connect the local vault before applying notes."}
          </p>
          <button type="button" className="btn" onClick={onOpenSettings}>
            Open Obsidian settings
          </button>
        </article>

        <article className="reader-workspace-card">
          <div className="home-card-head">
            <span>Safety</span>
            <small>Preview/apply</small>
          </div>
          <ul className="notes-safety-list">
            <li>Preview first.</li>
            <li>Choose destination.</li>
            <li>Apply explicitly.</li>
            <li>No silent memory, Project Map, or vault updates.</li>
          </ul>
        </article>

        <article className="reader-workspace-card">
          <div className="home-card-head">
            <span>Start a Preview</span>
            <small>Context</small>
          </div>
          <p className="reader-muted">
            Select a passage, explain a document, summarize a project, trace a
            term, or plan the day, then ask Zayn to make it a note.
          </p>
          <div className="home-card-actions">
            <button type="button" onClick={onOpenReader}>Open Reader</button>
            <button type="button" onClick={onOpenProjects}>Open Projects</button>
          </div>
        </article>
      </section>

      <section className="notes-main-panel">
        <ObsidianPreviewCard
          source={pendingCapture}
          destination={selectedDestination}
          preview={preview}
          applyResult={applyResult}
          isPreviewLoading={isPreviewLoading}
          isApplying={isApplying}
          error={error}
          onGeneratePreview={generatePreview}
          onApply={() => void applyPreview("create_note")}
          onQueue={() => void applyPreview("queue_only")}
          onDiscard={() => {
            setPreview(null);
            setApplyResult(null);
            onClearPendingCapture();
          }}
          onCopyMarkdown={() => void copyMarkdown()}
        />

        <article className="obsidian-destination-section">
          <div className="home-card-head">
            <span>Destination</span>
            <small>{destinationLabel(selectedDestination)}</small>
          </div>
          <h2>Choose where the knowledge belongs</h2>
          <p>
            Zayn shows unavailable destinations instead of guessing. Raw vault
            paths appear only after a generated preview.
          </p>
          <ObsidianDestinationChooser
            destinations={destinations}
            selectedDestination={selectedDestination}
            onSelectDestination={(next) => {
              setSelectedDestination(next);
              setPreview(null);
              setApplyResult(null);
              setError(null);
            }}
          />
        </article>

        <section className="notes-history-grid" aria-label="Knowledge Weaving history">
          <article className="reader-workspace-card">
            <div className="home-card-head">
              <span>Preview / Apply History</span>
              <small>{history.length ? `${history.length} recent` : "None yet"}</small>
            </div>
            {history.length === 0 ? (
              <p className="reader-muted">
                Generated previews and applied notes will appear here from
                Zayn's local App Support history.
              </p>
            ) : (
              <div className="notes-history-list">
                {history.map((item) => (
                  <div key={item.id} className="notes-history-item">
                    <div>
                      <strong>{item.title}</strong>
                      <span>{formatHistoryDate(item.createdAt)} · {item.status}</span>
                    </div>
                    <p>{item.previewExcerpt || item.destination}</p>
                    {item.vaultPath && <small>{item.vaultPath}</small>}
                  </div>
                ))}
              </div>
            )}
          </article>
        </section>
      </section>
    </main>
  );
}
