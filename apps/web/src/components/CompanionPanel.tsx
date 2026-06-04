import type { RefObject } from "react";
import type { ActiveSurface, AskZaynRouteResult, ContextSnapshot, ZaynCommandAction } from "../assistant/actionTypes";
import type { CompanionVisualState } from "./CompanionOrb";
import { ActionResultStack } from "./ActionResultStack";
import { CompanionCommandInput } from "./CompanionCommandInput";
import { CompanionContextChips } from "./CompanionContextChips";
import { CompanionQuickActions } from "./CompanionQuickActions";
import { CompanionStateIndicator } from "./CompanionStateIndicator";
import { VoicePushToTalkButton } from "./VoicePushToTalkButton";

interface CompanionPanelProps {
  activeSurface: ActiveSurface;
  contextSnapshot: ContextSnapshot;
  visualState: CompanionVisualState;
  command: string;
  result: AskZaynRouteResult | null;
  helperCopy: string;
  inputRef?: RefObject<HTMLInputElement>;
  onCommandChange: (value: string) => void;
  onCommandSubmit: (command?: string) => void;
  onVoiceCommandSubmit: (command: string) => void;
  onOpenVoiceSettings: () => void;
  onExecuteAction: (action: ZaynCommandAction) => void;
  onCancelAction: (action: ZaynCommandAction) => void;
  onClose: () => void;
}

export function CompanionPanel({
  activeSurface,
  contextSnapshot,
  visualState,
  command,
  result,
  helperCopy,
  inputRef,
  onCommandChange,
  onCommandSubmit,
  onVoiceCommandSubmit,
  onOpenVoiceSettings,
  onExecuteAction,
  onCancelAction,
  onClose,
}: CompanionPanelProps) {
  return (
    <section id="zayn-companion-panel" className="companion-panel" aria-label="Zayn Companion" role="region">
      <div className="companion-panel-head">
        <div>
          <div className="companion-kicker">Companion Mode</div>
          <h2>Ask with current context</h2>
        </div>
        <button type="button" className="companion-close" onClick={onClose} aria-label="Close companion">
          ×
        </button>
      </div>

      <CompanionStateIndicator state={visualState} />
      <CompanionContextChips snapshot={contextSnapshot} />

      <CompanionCommandInput
        value={command}
        inputRef={inputRef}
        onChange={onCommandChange}
        onSubmit={() => onCommandSubmit()}
      />

      <VoicePushToTalkButton
        activeSurface={activeSurface}
        onTranscriptSubmit={onVoiceCommandSubmit}
        onOpenVoiceSettings={onOpenVoiceSettings}
      />

      <div className="companion-response" aria-live="polite">
        <span>Context helper</span>
        <p>{helperCopy}</p>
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
        <span>Quick actions</span>
        <small>Routed through Ask Zayn</small>
      </div>
      <CompanionQuickActions
        activeSurface={activeSurface}
        onSubmitCommand={(quickCommand) => onCommandSubmit(quickCommand)}
      />
    </section>
  );
}
