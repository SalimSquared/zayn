import type { ContextSnapshot } from "../assistant/actionTypes";

interface ContextSnapshotChipsProps {
  snapshot: ContextSnapshot;
}

function clip(value: string, max = 72): string {
  return value.length > max ? `${value.slice(0, max - 1)}...` : value;
}

export function ContextSnapshotChips({ snapshot }: ContextSnapshotChipsProps) {
  const chips = [
    `Surface: ${snapshot.activeSurface}`,
    snapshot.hasActiveProject
      ? `Project: ${clip(snapshot.activeProjectTitle ?? "Unknown")}`
      : "No active project",
    snapshot.hasActiveQuestion
      ? `Question: ${clip(snapshot.activeQuestion ?? "")}`
      : undefined,
    snapshot.hasSources
      ? `Sources: ${snapshot.sourceCount}`
      : undefined,
    snapshot.hasActiveDocument
      ? `Document: ${clip(snapshot.activeDocumentTitle ?? "Unknown")}`
      : undefined,
    snapshot.hasUsableSelection
      ? `Passage: ${clip(snapshot.selectedPassageText ?? "")}`
      : undefined,
    snapshot.activeSegmentId && !snapshot.hasUsableSelection
      ? `Segment: ${snapshot.activeSegmentText ? clip(snapshot.activeSegmentText, 40) : snapshot.activeSegmentId}` 
      : undefined,
    snapshot.ttsState ? `TTS: ${snapshot.ttsState}` : undefined,
    snapshot.openTaskCount !== null
      ? `Tasks: ${snapshot.openTaskCount} open`
      : undefined,
    snapshot.dueTodayTaskCount
      ? `Due today: ${snapshot.dueTodayTaskCount}`
      : undefined,
    snapshot.overdueTaskCount
      ? `Overdue: ${snapshot.overdueTaskCount}`
      : undefined,
  ].filter(Boolean) as string[];

  return (
    <div className="context-snapshot" aria-label="Ask Zayn context snapshot">
      {chips.map((chip) => (
        <span
          key={chip}
          className={chip.startsWith("No ") || chip.includes("unavailable") || chip.includes("unknown")
            ? "context-chip-missing"
            : undefined}
        >
          {chip}
        </span>
      ))}
    </div>
  );
}
