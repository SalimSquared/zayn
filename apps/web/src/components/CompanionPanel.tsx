import type { ActiveSurface, AskZaynRouteResult, ContextSnapshot, ZaynCommandAction, ZaynCommandLifecycle } from "../assistant/actionTypes";
import type { ActionPlan } from "../assistant/actionPlanTypes";
import type { VoiceActionEvent } from "../voice/voicePresenceTypes";
import type { ConversationSession, ConversationMemory } from "../voice/conversationModeTypes";
import { ActionResultStack } from "./ActionResultStack";
import { CompanionContextChips } from "./CompanionContextChips";
import { CompanionQuickActions } from "./CompanionQuickActions";
import { VoiceActionEventStream } from "./VoiceActionEventStream";

interface CompanionPanelProps {
  activeSurface: ActiveSurface;
  contextSnapshot: ContextSnapshot;
  result: AskZaynRouteResult | null;
  commandLifecycle?: ZaynCommandLifecycle | null;
  speechStatus?: {
    enabled: boolean;
    label: string;
    error?: string | null;
  };
  helperCopy: string;
  wakeStatus?: string | null;
  voiceEvents?: VoiceActionEvent[];
  conversation?: {
    id: string;
    mode: ConversationSession["mode"];
    state: ConversationSession["state"];
    turnCount: number;
    maxTurns: number;
    isActive: boolean;
    handsFreeReadOnlyEnabled?: boolean;
    turnTakingEnabled?: boolean;
    interruptionControlsEnabled?: boolean;
    bargeInMode?: "off" | "stop_button_only" | "planned";
    isSpeaking?: boolean;
    memory?: ConversationMemory | null;
    globalWake?: {
      enabled: boolean;
      paused: boolean;
      keepAlive: boolean;
      modelLabel?: string;
      modelType?: string;
    };
  } | null;
  onCommandSubmit: (command?: string) => void;
  onTalkStart?: () => void;
  onTalkStop?: () => void;
  isRecording?: boolean;
  isTranscribing?: boolean;
  onEndConversation?: () => void;
  voiceV2?: {
    state: string;
    error: string | null;
    transcript: any;
    diagnostics: {
      blobSize?: number;
      mimeType?: string;
      duration?: number;
      provider?: string;
      model?: string;
      endpoint?: string;
    } | null;
    isRecording: boolean;
    isTranscribing: boolean;
    reset: () => void;
  };
  onPauseConversation?: () => void;
  onResumeConversation?: () => void;
  onStopSpeaking?: () => void;
  onExecuteAction: (action: ZaynCommandAction) => void;
  onCancelAction: (action: ZaynCommandAction) => void;
  onClose: () => void;
  studyMode?: any;
  actionPlan?: ActionPlan | null;
}

export function CompanionPanel({
  activeSurface,
  contextSnapshot,
  result,
  commandLifecycle,
  speechStatus,
  helperCopy,
  wakeStatus,
  voiceEvents,
  conversation,
  onCommandSubmit,
  onTalkStart,
  onTalkStop,
  isRecording,
  isTranscribing,
  onEndConversation,
  voiceV2,
  onPauseConversation,
  onResumeConversation,
  onStopSpeaking,
  onExecuteAction,
  onCancelAction,
  onClose,
  studyMode,
  actionPlan,
}: CompanionPanelProps) {
  return (
    <section id="zayn-companion-panel" className="companion-panel" aria-label="Zayn Companion" role="region">
      <div className="companion-panel-head">
        <div>
          <h2>Zayn</h2>
          <p>Ask with current context</p>
        </div>
        <span className="companion-panel-status">Local-first · permissioned</span>
        <button type="button" className="companion-close" onClick={onClose} aria-label="Close companion">
          ×
        </button>
      </div>

      <CompanionContextChips snapshot={contextSnapshot} />

      <p className="companion-helper-line">{helperCopy}</p>

      {voiceEvents && voiceEvents.length > 0 && (
        <VoiceActionEventStream events={voiceEvents} />
      )}

      {wakeStatus && (
        <div className="companion-wake-status-card">
          <p>{wakeStatus}</p>
        </div>
      )}

      {(commandLifecycle || speechStatus) && (
        <div className="companion-command-lifecycle" aria-live="polite">
          <div className="companion-lifecycle-main">
            {commandLifecycle?.stage === "complete" ? (
              <div className="companion-status-line">
                <span className="status-chip success" style={{ background: "#4a6d3c" }}>Complete</span>
                {(commandLifecycle.speechStatus === "complete" || speechStatus?.label?.toLowerCase().includes("spoke")) && (
                  <span className="status-chip info" style={{ background: "#6d7d4c" }}>Spoken</span>
                )}
                {result?.actions[0]?.safetyClass === "read_only" && (
                  <span className="status-chip ghost">Read-only</span>
                )}
                {activeSurface && <span className="status-chip ghost">{activeSurface}</span>}
              </div>
            ) : (
              <div className="companion-working-line">
                <strong style={{ color: "var(--gold-high)", textTransform: "capitalize" }}>
                  {commandLifecycle?.stage?.replace(/_/g, " ") ?? "Idle"}...
                </strong>
                {commandLifecycle?.transcriptPreview && (
                  <small style={{ color: "var(--text-soft)" }}>Heard: "{commandLifecycle.transcriptPreview}"</small>
                )}
              </div>
            )}
          </div>

          <details className="companion-details">
            <summary>Cartesia Voice Diagnostics</summary>
            <div className="companion-lifecycle-grid" style={{ marginTop: "8px" }}>
              <strong>Recording</strong>
              <div style={{ gridColumn: "span 2", padding: "4px 0" }}>
                <div className="diagnostics-grid compact">
                  <span>State</span><strong>{voiceV2?.isRecording ? "Recording" : voiceV2?.isTranscribing ? "Finished" : "Idle"}</strong>
                  <span>MIME</span><strong>{voiceV2?.diagnostics?.mimeType || "n/a"}</strong>
                  <span>Size</span><strong>{voiceV2?.diagnostics?.blobSize ? `${(voiceV2.diagnostics.blobSize / 1024).toFixed(1)} KB` : "0 KB"}</strong>
                  <span>Duration</span><strong>{voiceV2?.diagnostics?.duration ? `${(voiceV2.diagnostics.duration / 1000).toFixed(1)}s` : "0s"}</strong>
                </div>
              </div>

              <strong>Transcription</strong>
              <div style={{ gridColumn: "span 2", padding: "4px 0" }}>
                <div className="diagnostics-grid compact">
                  <span>Provider</span><strong>{voiceV2?.diagnostics?.provider || "Cartesia Ink"}</strong>
                  <span>Model</span><strong>{voiceV2?.diagnostics?.model || "ink-whisper"}</strong>
                  <span>Status</span><strong>{voiceV2?.isTranscribing ? "Processing..." : voiceV2?.transcript ? "Complete" : voiceV2?.error ? "Failed" : "Waiting"}</strong>
                  {voiceV2?.error && <><span style={{ color: "var(--red)" }}>Error</span><strong style={{ color: "var(--red)" }}>{voiceV2.error}</strong></>}
                </div>
              </div>

              <strong>Routing</strong>
              <div style={{ gridColumn: "span 2", padding: "4px 0" }}>
                <div className="diagnostics-grid compact">
                  <span>Route</span><strong>{commandLifecycle?.routeLabel ?? "Waiting"}</strong>
                  <span>Confidence</span><strong>{commandLifecycle?.confidence ?? "n/a"}</strong>
                  <span>Action</span><strong>{commandLifecycle?.actionId || "none"}</strong>
                </div>
              </div>

              <strong>Speech</strong>
              <div style={{ gridColumn: "span 2", padding: "4px 0" }}>
                <div className="diagnostics-grid compact">
                  <span>Model</span><strong>sonic-3.5</strong>
                  <span>Provider</span><strong>{commandLifecycle?.speechProvider || "Cartesia Sonic"}</strong>
                  <span>Status</span><strong>{speechStatus?.label ?? "Idle"}</strong>
                </div>
              </div>
            </div>
          </details>

          {commandLifecycle?.responseText && commandLifecycle.stage !== "routing" && (
            <p className="companion-response-text" style={{ color: "var(--text)", fontSize: "13px", marginTop: "12px" }}>
              {commandLifecycle.responseText}
            </p>
          )}

          {(commandLifecycle?.error || speechStatus?.error) && (
            <p className="voice-ptt-error">{commandLifecycle?.error || speechStatus?.error}</p>
          )}

          {onStopSpeaking && (conversation?.isSpeaking || speechStatus?.label === "Speaking") && (
            <div style={{ marginTop: "12px" }}>
              <button
                type="button"
                className="btn btn-accent"
                onClick={onStopSpeaking}
                style={{ width: "100%", height: "36px", fontWeight: 700 }}
              >
                Stop speaking
              </button>
            </div>
          )}
        </div>
      )}

      {conversation?.isActive && (
        <div className="companion-conversation-card">
          <div>
            <span>{conversation.mode === "conversation" ? "Conversation mode" : "Single command"}</span>
            <strong>{conversation.state.replace(/_/g, " ")}</strong>
            <small>Turn {conversation.turnCount} of {conversation.maxTurns} · review required before actions</small>
            {conversation.handsFreeReadOnlyEnabled && <small>Read-only auto-reply enabled</small>}
            {conversation.turnTakingEnabled && <small>Interruptions: stop button / pause words</small>}
          </div>
          {conversation.memory && (
            <div className="companion-conversation-memory">
              {conversation.memory.currentTopic && (
                <div className="memory-item">
                  <span className="memory-label">Topic</span>
                  <span className="memory-value">{conversation.memory.currentTopic}</span>
                </div>
              )}
              {(conversation.memory.activeProjectId || conversation.memory.activeDocumentId) && (
                <div className="memory-item">
                  <span className="memory-label">Context</span>
                  <span className="memory-value">
                    {conversation.memory.activeProjectId && `Project: ${conversation.memory.activeProjectId}`}
                    {conversation.memory.activeProjectId && conversation.memory.activeDocumentId && " · "}
                    {conversation.memory.activeDocumentId && `Doc: ${conversation.memory.activeDocumentId}`}
                  </span>
                </div>
              )}
              {contextSnapshot.hasUsableSelection && (
                <div className="memory-item">
                  <span className="memory-label">Context</span>
                  <span className="memory-value">Using selected passage</span>
                </div>
              )}
              {conversation.memory.lastReadPassage && (
                <div className="memory-item">
                  <span className="memory-label">Reading</span>
                  <span className="memory-value">Last: {conversation.memory.lastReadPassage}</span>
                </div>
              )}
              {contextSnapshot.playbackActive && (
                <div className="memory-item">
                  <span className="memory-label">State</span>
                  <span className="memory-value">{contextSnapshot.ttsState}</span>
                </div>
              )}
              {conversation.memory.unresolvedFollowUpTarget && (
                <div className="memory-item">
                  <span className="memory-label">Target</span>
                  <span className="memory-value">Refers to "{conversation.memory.unresolvedFollowUpTarget}"</span>
                </div>
              )}
              {conversation.globalWake && (
                <div className="memory-item">
                  <span className="memory-label">Background</span>
                  <span className={`memory-value ${conversation.globalWake.enabled ? "text-success" : ""}`}>
                    {conversation.globalWake.enabled 
                      ? (conversation.globalWake.paused ? "Paused" : `Active (${conversation.globalWake.modelLabel || "Local"})`)
                      : "Off"}
                  </span>
                </div>
              )}
            </div>
          )}
          <div className="companion-conversation-actions">
            {conversation.interruptionControlsEnabled && (
              <button
                type="button"
                className="btn-ghost"
                onClick={onStopSpeaking}
                disabled={!conversation.isSpeaking}
              >
                Stop speaking
              </button>
            )}
            {conversation.state === "paused" ? (
              <button type="button" className="btn-ghost" onClick={onResumeConversation}>
                Resume
              </button>
            ) : (
              <button type="button" className="btn-ghost" onClick={onPauseConversation}>
                Pause
              </button>
            )}
            <button type="button" className="btn-secondary" onClick={onEndConversation}>
              End
            </button>
          </div>
        </div>
      )}

      {studyMode?.state?.isActive && (
        <div className="companion-study-card">
          <div className="study-head">
            <strong>Study Mode</strong>
            <span className="study-source">Context: {studyMode.state.sourceTitle}</span>
          </div>
          
          <div className="study-question">
            <span className="question-label">Question {studyMode.state.currentQuestionIndex + 1}</span>
            <p>{studyMode.currentQuestion?.text}</p>
          </div>

          {studyMode.state.lastFeedback && (
            <div className="study-feedback">
              <p>{studyMode.state.lastFeedback}</p>
            </div>
          )}

          <div className="study-stats">
            <span title="Correct">✅ {studyMode.state.correctCount}</span>
            <span title="Partial">⚠️ {studyMode.state.partialCount}</span>
            <span title="Needs review">❌ {studyMode.state.reviewCount}</span>
          </div>

          <div className="study-actions">
            <button 
              type="button" 
              className="btn btn-xs"
              onClick={() => onCommandSubmit("give me a hint")}
            >
              Hint
            </button>
            <button 
              type="button" 
              className="btn btn-xs"
              onClick={() => onCommandSubmit("next question")}
            >
              Next
            </button>
            <button 
              type="button" 
              className="btn btn-xs btn-ghost"
              onClick={() => onCommandSubmit("stop quiz")}
            >
              End
            </button>
          </div>
        </div>
      )}

      {actionPlan && (
        <div className="companion-plan-card">
          <div className="plan-head">
            <strong>Action Plan</strong>
            <span className="plan-status">{actionPlan.status.replace(/_/g, " ")}</span>
          </div>
          
          <div className="plan-steps">
            {actionPlan.steps.map((step, index) => (
              <div 
                key={step.id} 
                className={`plan-step ${index === actionPlan.currentStepIndex ? "active" : ""} ${index < actionPlan.currentStepIndex ? "completed" : ""}`}
              >
                <div className="step-marker">{index < actionPlan.currentStepIndex ? "✓" : index + 1}</div>
                <div className="step-content">
                  <div className="step-label">{step.label}</div>
                  <div className="step-safety">{step.safetyClass.replace(/_/g, " ")}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="plan-actions">
            {actionPlan.status === "awaiting_review" ? (
              <button 
                type="button" 
                className="btn btn-xs btn-accent"
                onClick={() => onCommandSubmit("start the plan")}
              >
                Start Plan
              </button>
            ) : (
              <button 
                type="button" 
                className="btn btn-xs"
                onClick={() => onCommandSubmit("run the next step")}
                disabled={actionPlan.currentStepIndex >= actionPlan.steps.length}
              >
                Run Next Step
              </button>
            )}
            <button 
              type="button" 
              className="btn btn-xs"
              onClick={() => onCommandSubmit("skip that step")}
              disabled={actionPlan.currentStepIndex >= actionPlan.steps.length}
            >
              Skip
            </button>
            <button 
              type="button" 
              className="btn btn-xs btn-ghost"
              onClick={() => onCommandSubmit("cancel the plan")}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="companion-composer" aria-label="Zayn Actions">
        {voiceV2?.transcript ? (
          <div className="voice-v2-preview">
            <div className="field-label">Zayn heard:</div>
            <textarea 
              className="field" 
              value={voiceV2.transcript.text} 
              readOnly 
              style={{ height: "60px", marginBottom: "8px" }}
            />
            <div className="field-group-row">
              <button 
                type="button" 
                className="btn btn-accent btn-block"
                onClick={() => {
                  onCommandSubmit(voiceV2.transcript.text);
                  voiceV2.reset();
                }}
              >
                Send
              </button>
              <button 
                type="button" 
                className="btn"
                onClick={() => voiceV2.reset()}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button 
            type="button" 
            className={`btn btn-block ${isRecording ? "btn-danger" : "btn-accent"}`} 
            style={{ height: "48px", fontSize: "16px", fontWeight: "bold" }}
            onClick={isRecording ? onTalkStop : onTalkStart}
            disabled={isTranscribing}
          >
            {isTranscribing ? "Transcribing..." : isRecording ? "Stop" : "Talk"}
          </button>
        )}
      </div>

      {result && (
        <div className="companion-response" aria-live="polite">
          <ActionResultStack
            result={result}
            compact
            onExecute={onExecuteAction}
            onCancel={onCancelAction}
          />
        </div>
      )}

      <div className="companion-section-title">
        <span>Suggested</span>
      </div>
      <CompanionQuickActions
        activeSurface={activeSurface}
        snapshot={contextSnapshot}
        onSubmitCommand={(quickCommand) => onCommandSubmit(quickCommand)}
      />
    </section>
  );
}
