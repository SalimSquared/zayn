import type { ZaynCommandAction } from "../assistant/actionTypes";
import { isExecutableAction } from "../assistant/actionTypes";
import { getActionSafetyCopyForClass } from "../assistant/actionRegistry";
import { ContextSnapshotChips } from "./ContextSnapshotChips";
import { VoicePlaybackResult } from "./VoicePlaybackResult";
import { ResearchActionResultCard } from "./ResearchActionResultCard";
import type { ProjectResearchResult, ProjectSynthesisPreviewResponse, TtsBenchmarkResponse } from "../types";

interface ActionPreviewCardProps {
  action: ZaynCommandAction;
  compact?: boolean;
  onExecute?: (action: ZaynCommandAction) => void;
  onCancel?: (action: ZaynCommandAction) => void;
}

const SAFETY_LABELS: Record<ZaynCommandAction["safetyClass"], string> = {
  read_only: "Read-only",
  internal_write_requires_confirmation: "Confirm write",
  internal_write_completed: "Local write",
  audio_generation_requires_confirmation: "Confirm audio",
  obsidian_preview_apply: "Preview/apply",
  project_memory_requires_confirmation: "Confirm memory",
  external_read_future: "Future read",
  external_write_future: "Future write",
  unavailable_future: "Future",
  forbidden: "Blocked",
};

const STATUS_LABELS: Record<ZaynCommandAction["status"], string> = {
  proposed: "Proposed",
  ready: "Ready",
  needs_confirmation: "Needs confirmation",
  running: "Running",
  completed: "Completed",
  failed: "Failed",
  unavailable: "Unavailable",
  missing_context: "Missing context",
};

const DECISION_LABELS: Record<NonNullable<ZaynCommandAction["executionDecision"]>, string> = {
  execute_now: "Runs now",
  preview_only: "Preview first",
  requires_confirmation: "Confirm first",
  blocked_future: "Future",
  blocked_forbidden: "Blocked",
  missing_context: "Needs context",
  missing_settings: "Needs settings",
};

function ctaFor(action: ZaynCommandAction): string {
  if (action.status === "running") return "Working...";
  if (action.status === "completed") return "Done";
  if (action.status === "failed") return "Failed";
  if (action.status === "missing_context") return "Context needed";
  if (action.status === "unavailable") {
    if (action.safetyClass === "forbidden") return "Blocked";
    if (action.safetyClass.includes("future")) return "Later phase";
    return "Unavailable";
  }
  if (action.confirmationRequired) {
    if (action.confirmationLabel) return action.confirmationLabel;
    if (action.id === "task.create_proposal") return "Create local task";
    if (action.id === "task.complete") return "Complete task";
    if (action.id === "task.reopen") return "Reopen task";
    if (action.id === "task.clear_completed") return "Archive completed";
    return "Confirm";
  }
  if (action.id.startsWith("nav.")) return "Open";
  if (action.id.startsWith("settings.")) return "Open settings";
  if (action.id.includes("import")) return "Continue";
  if (action.id.startsWith("project.")) return "Run";
  if (action.id.startsWith("document.")) return "Run";
  return "Run";
}

export function ActionPreviewCard({ action, compact = false, onExecute, onCancel }: ActionPreviewCardProps) {
  const executable = isExecutableAction(action);
  const ttsResult = action.payload.ttsResult as TtsBenchmarkResponse | undefined;
  const researchResult = action.payload.researchResult as ProjectResearchResult | undefined;
  const synthesisPreview = action.payload.synthesisPreview as ProjectSynthesisPreviewResponse | undefined;

  return (
    <article
      className={`action-preview-card action-preview-${action.status}${compact ? " action-preview-compact" : ""}`}
      aria-label={action.label}
    >
      <div className="action-preview-head">
        <div>
          <span className="action-preview-kicker">Zayn understood</span>
          <h3>{action.label}</h3>
        </div>
        <div className="action-preview-badges">
          <span>{SAFETY_LABELS[action.safetyClass]}</span>
          <span>{STATUS_LABELS[action.status]}</span>
        </div>
      </div>

      <p>{action.description}</p>
      <small className="action-safety-copy">
        {getActionSafetyCopyForClass(action.safetyClass)}
      </small>
      {(action.executionDecision || action.previewTitle) && (
        <small className="action-decision-copy">
          {action.previewTitle ?? (action.executionDecision ? DECISION_LABELS[action.executionDecision] : null)}
          {action.executionDecision && action.previewTitle ? ` · ${DECISION_LABELS[action.executionDecision]}` : ""}
        </small>
      )}
      {(action.modelRole || action.voiceProvider || action.fallbackLabel) && (
        <div className="action-capability-row">
          {action.modelRole && <span>Role: {action.modelRole.replace(/_/g, " ")}</span>}
          {action.voiceProvider && <span>Voice: {action.voiceProvider}</span>}
          {action.fallbackLabel && <span>Fallback: {action.fallbackLabel}</span>}
        </div>
      )}
      <ContextSnapshotChips snapshot={action.contextSnapshot} />

      {action.resultSummary && (
        <div className="action-result-summary">{action.resultSummary}</div>
      )}

      {action.status === "completed" && action.id === "tts.speak_selected" && ttsResult && (
        <VoicePlaybackResult
          audioUrl={ttsResult.audio_url}
          provider={ttsResult.tts_provider ?? "Microsoft TTS"}
          durationMs={ttsResult.duration_ms}
          cached={ttsResult.cached}
          charCount={typeof action.payload.charCount === "number" ? action.payload.charCount : 0}
        />
      )}

      {action.status === "completed" && (researchResult || synthesisPreview) && (
        <ResearchActionResultCard
          research={researchResult}
          synthesisPreview={synthesisPreview}
          compact={compact}
        />
      )}

      {action.status === "completed" && action.id === "document.explain_selection" && action.resultMarkdown && !compact && (
        <div className="action-explanation-card">
          <div className="action-explanation-head">
            <strong>Explaining selected passage</strong>
            <span className="chip chip-soft">Document explanation / DeepSeek Pro</span>
          </div>
          <p className="reader-excerpt">"{action.contextSnapshot.selectedPassageText}"</p>
          <div className="action-explanation-answer">
            {action.resultMarkdown}
          </div>
        </div>
      )}

      {compact && action.resultMarkdown && action.id !== "tts.speak_selected" ? (
        <details className="action-result-details">
          <summary>Show result</summary>
          <pre className="action-result-markdown">{action.resultMarkdown}</pre>
        </details>
      ) : action.resultMarkdown && action.id !== "tts.speak_selected" && action.id !== "document.explain_selection" && !(researchResult || synthesisPreview) && (
        <pre className="action-result-markdown">{action.resultMarkdown}</pre>
      )}
      
      {action.errorMessage && (
        <div className="action-result-error">{action.errorMessage}</div>
      )}
      {action.disabledReason && !action.errorMessage && (
        <small className="action-disabled-reason">{action.disabledReason}</small>
      )}

      <div className="action-preview-footer">
        <button
          type="button"
          onClick={() => onExecute?.(action)}
          disabled={!executable}
        >
          {ctaFor(action)}
        </button>
        {action.confirmationRequired && onCancel && (
          <button
            type="button"
            className="action-secondary-button"
            onClick={() => onCancel(action)}
          >
            Cancel
          </button>
        )}
        {action.payload.previewOnly === true && (
          <small>No backend action was executed.</small>
        )}
      </div>
    </article>
  );
}
