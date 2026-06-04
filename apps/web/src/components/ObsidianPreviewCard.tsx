import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type {
  KnowledgeCaptureSource,
  KnowledgeWeaveApplyResponse,
  KnowledgeWeavePreviewResponse,
  ObsidianNoteDestinationId,
} from "../types";
import { destinationLabel } from "../assistant/knowledgeCapture";

interface ObsidianPreviewCardProps {
  source: KnowledgeCaptureSource | null;
  destination: ObsidianNoteDestinationId;
  preview: KnowledgeWeavePreviewResponse | null;
  applyResult: KnowledgeWeaveApplyResponse | null;
  isPreviewLoading: boolean;
  isApplying: boolean;
  error: string | null;
  onGeneratePreview: () => void;
  onApply: () => void;
  onQueue: () => void;
  onDiscard: () => void;
  onCopyMarkdown: () => void;
}

function sourceLabel(source: KnowledgeCaptureSource): string {
  return source.sourceType.replace(/_/g, " ");
}

function safeRelativePath(path: string): string {
  const normalized = path.replace(/\\/g, "/");
  const parts = normalized.split("/");
  return parts.slice(Math.max(0, parts.length - 4)).join("/");
}

export function ObsidianPreviewCard({
  source,
  destination,
  preview,
  applyResult,
  isPreviewLoading,
  isApplying,
  error,
  onGeneratePreview,
  onApply,
  onQueue,
  onDiscard,
  onCopyMarkdown,
}: ObsidianPreviewCardProps) {
  if (!source) {
    return (
      <article className="obsidian-preview-card obsidian-preview-empty">
        <div className="home-card-head">
          <span>Pending Preview</span>
          <small>No capture source</small>
        </div>
        <h2>Nothing is waiting to become a note</h2>
        <p>
          Select a passage, explain a document, summarize a project, trace a term,
          plan the day, or type the text you want to preserve.
        </p>
      </article>
    );
  }

  return (
    <article className="obsidian-preview-card">
      <div className="obsidian-preview-topline">
        <span>Preview only</span>
        <span>Apply required</span>
      </div>

      <div className="obsidian-preview-head">
        <div>
          <p className="home-kicker">{sourceLabel(source)} · {destinationLabel(destination)}</p>
          <h2>{preview?.title ?? source.title}</h2>
          <p>
            {source.sourceDocumentTitle && <>Document: {source.sourceDocumentTitle}. </>}
            {source.sourceProjectTitle && <>Project: {source.sourceProjectTitle}. </>}
            {source.activeQuestion && <>Question: {source.activeQuestion}. </>}
            {source.traceTerm && <>Trace term: {source.traceTerm}. </>}
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={onDiscard}>
          Discard
        </button>
      </div>

      <div className="obsidian-source-excerpt">
        <strong>What Zayn will capture</strong>
        <p>{source.excerpt || source.body.slice(0, 520)}</p>
      </div>

      {error && <div className="inline-error">{error}</div>}

      {!preview ? (
        <div className="obsidian-preview-actions">
          <button type="button" className="btn btn-accent" onClick={onGeneratePreview} disabled={isPreviewLoading}>
            {isPreviewLoading ? "Generating preview..." : "Generate preview"}
          </button>
          <small>No Obsidian file is written when preview is generated.</small>
        </div>
      ) : (
        <>
          <div className="obsidian-preview-destination">
            <span>Destination</span>
            <strong>{preview.destination_path}</strong>
            <small>{preview.validation.ok ? "Validated inside configured vault" : "Needs review before apply"}</small>
          </div>

          {[...preview.warnings, ...preview.validation.errors].length > 0 && (
            <div className="weave-warning-list">
              {[...preview.warnings, ...preview.validation.errors].map((warning) => (
                <div key={warning}>{warning}</div>
              ))}
            </div>
          )}

          <div className="obsidian-rendered-preview">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{preview.markdown}</ReactMarkdown>
          </div>

          {applyResult && (
            <div className="weave-success-state">
              <div className="weave-success-header">
                {applyResult.queued ? "Queued for later review" : applyResult.already_applied ? "Already applied" : "Applied to Obsidian"}
              </div>
              {applyResult.created_files?.map((path) => (
                <div key={path} className="weave-file-path">{safeRelativePath(path)}</div>
              ))}
              {applyResult.updated_files?.length > 0 && (
                <p className="reader-muted">
                  Managed sections updated: {applyResult.updated_files.length}. Project Memory was not changed.
                </p>
              )}
            </div>
          )}

          <div className="obsidian-preview-actions">
            <button
              type="button"
              className="btn btn-accent"
              onClick={onApply}
              disabled={isApplying || !preview.validation.ok || Boolean(applyResult)}
            >
              {isApplying ? "Applying..." : "Apply to Obsidian"}
            </button>
            <button type="button" className="btn" onClick={onQueue} disabled={isApplying || Boolean(applyResult)}>
              Add to Weaving Queue
            </button>
            <button type="button" className="btn btn-ghost" onClick={onCopyMarkdown}>
              Copy Markdown
            </button>
          </div>
        </>
      )}
    </article>
  );
}
