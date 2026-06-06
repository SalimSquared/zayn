import type { AskZaynRouteResult, ZaynCommandAction } from "../assistant/actionTypes";
import { ActionPreviewCard } from "./ActionPreviewCard";

interface ActionResultStackProps {
  result: AskZaynRouteResult;
  compact?: boolean;
  onExecute: (action: ZaynCommandAction) => void;
  onCancel: (action: ZaynCommandAction) => void;
}

export function ActionResultStack({ result, compact = false, onExecute, onCancel }: ActionResultStackProps) {
  return (
    <div className={`ask-zayn-action-stack${compact ? " ask-zayn-action-stack-compact" : ""}`}>
      <div className="action-route-summary">
        <span>Deterministic route · {result.confidence} confidence</span>
        <small>User said: "{result.command}"</small>
        <p>{result.assistantMessage}</p>
        {result.clarificationPrompt && <small>{result.clarificationPrompt}</small>}
      </div>
      {result.actions.map((action) => (
        <ActionPreviewCard
          key={`${result.command}-${action.id}-${JSON.stringify(action.payload)}`}
          action={action}
          compact={compact}
          onExecute={onExecute}
          onCancel={onCancel}
        />
      ))}
    </div>
  );
}
