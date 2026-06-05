export type CompanionVisualState = "idle" | "focused" | "thinking" | "listening" | "speaking" | "future";

interface CompanionOrbProps {
  state: CompanionVisualState;
  isOpen: boolean;
}

export function CompanionOrb({ state, isOpen }: CompanionOrbProps) {
  return (
    <span className={`companion-orb companion-orb-${state}${isOpen ? " open" : ""}`} aria-hidden="true">
      <span className="companion-orb-core">Z</span>
    </span>
  );
}
