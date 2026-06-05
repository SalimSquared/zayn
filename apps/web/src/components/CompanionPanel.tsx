import type { RefObject } from "react";
import type { ActiveSurface, AskZaynRouteResult, ContextSnapshot, ZaynCommandAction } from "../assistant/actionTypes";
import type { VoiceTranscript } from "../voice/voiceTypes";
import type { VoiceActionEvent } from "../voice/voicePresenceTypes";
import { ActionResultStack } from "./ActionResultStack";
import { CompanionCommandInput } from "./CompanionCommandInput";
import { CompanionContextChips } from "./CompanionContextChips";
import { CompanionQuickActions } from "./CompanionQuickActions";
import { VoicePushToTalkButton } from "./VoicePushToTalkButton";
import { WakeTranscriptPreview } from "./WakeTranscriptPreview";
import { VoiceActionEventStream } from "./VoiceActionEventStream";

interface CompanionPanelProps {
  activeSurface: ActiveSurface;
  contextSnapshot: ContextSnapshot;
  command: string;
  result: AskZaynRouteResult | null;
  helperCopy: string;
  wakeTranscript?: VoiceTranscript | null;
  wakeStatus?: string | null;
  voiceEvents?: VoiceActionEvent[];
  inputRef?: RefObject<HTMLInputElement>;
  onCommandChange: (value: string) => void;
  onCommandSubmit: (command?: string) => void;
  onVoiceCommandSubmit: (command: string) => void;
  onWakeTranscriptSend: (command: string) => void;
  onWakeTranscriptCancel: () => void;
  onOpenVoiceSettings: () => void;
  onExecuteAction: (action: ZaynCommandAction) => void;
  onCancelAction: (action: ZaynCommandAction) => void;
  onClose: () => void;
}

export function CompanionPanel({
  activeSurface,
  contextSnapshot,
  command,
  result,
  helperCopy,
  wakeTranscript,
  wakeStatus,
  voiceEvents,
  inputRef,
  onCommandChange,
  onCommandSubmit,
  onVoiceCommandSubmit,
  onWakeTranscriptSend,
  onWakeTranscriptCancel,
  onOpenVoiceSettings,
  onExecuteAction,
  onCancelAction,
  onClose,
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

      {wakeTranscript && (
        <WakeTranscriptPreview
          transcript={wakeTranscript}
          onSend={onWakeTranscriptSend}
          onCancel={onWakeTranscriptCancel}
        />
      )}

      <div className="companion-composer" aria-label="Ask Zayn">
        <CompanionCommandInput
          value={command}
          inputRef={inputRef}
          onChange={onCommandChange}
          onSubmit={() => onCommandSubmit()}
        />

        <VoicePushToTalkButton
          activeSurface={activeSurface}
          contextSnapshot={contextSnapshot}
          onTranscriptSubmit={onVoiceCommandSubmit}
          onOpenVoiceSettings={onOpenVoiceSettings}
        />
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
