import type { CompanionVisualState } from "./CompanionOrb";

interface CompanionStateIndicatorProps {
  state: CompanionVisualState;
}

const STATE_COPY: Record<CompanionVisualState, { label: string; detail: string }> = {
  idle: {
    label: "Idle",
    detail: "Ready inside Zayn",
  },
  focused: {
    label: "Focused",
    detail: "Using visible app context",
  },
  thinking: {
    label: "Working",
    detail: "Routing through Ask Zayn",
  },
  future: {
    label: "Future",
    detail: "Voice is not enabled yet",
  },
};

export function CompanionStateIndicator({ state }: CompanionStateIndicatorProps) {
  const copy = STATE_COPY[state];
  return (
    <div className={`companion-state companion-state-${state}`} role="status" aria-live="polite">
      <span className="companion-state-dot" aria-hidden="true" />
      <span>{copy.label}</span>
      <small>{copy.detail}</small>
    </div>
  );
}
