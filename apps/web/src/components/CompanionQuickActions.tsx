import type { ActiveSurface, ContextSnapshot } from "../assistant/actionTypes";
import { getSuggestedActions } from "../assistant/actionRegistry";

interface CompanionQuickActionsProps {
  activeSurface: ActiveSurface;
  snapshot: ContextSnapshot;
  onSubmitCommand: (command: string) => void;
}

export function CompanionQuickActions({
  activeSurface,
  snapshot,
  onSubmitCommand,
}: CompanionQuickActionsProps) {
  const actions = getSuggestedActions(activeSurface, snapshot);
  if (!actions.length) return null;

  return (
    <div className="companion-actions companion-action-chips" aria-label="Companion quick actions">
      {actions.map((action) => (
        <button
          type="button"
          key={`${activeSurface}-${action.id}`}
          className="companion-action-chip"
          onClick={() => onSubmitCommand(action.command ?? action.aliases[0] ?? action.title)}
        >
          {action.shortTitle ?? action.title}
        </button>
      ))}
    </div>
  );
}
