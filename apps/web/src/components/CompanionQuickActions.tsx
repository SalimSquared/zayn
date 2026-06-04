import type { ActiveSurface } from "../assistant/actionTypes";

interface CompanionQuickActionsProps {
  activeSurface: ActiveSurface;
  onSubmitCommand: (command: string) => void;
}

const QUICK_ACTIONS: Partial<Record<ActiveSurface, Array<{ label: string; command: string }>>> = {
  reader: [
    { label: "Explain passage", command: "Explain this passage" },
    { label: "Read aloud", command: "Read this aloud" },
    { label: "Summarize", command: "Summarize current document" },
    { label: "Reading task", command: "Add task from this reading" },
    { label: "Note preview", command: "Save this to Obsidian" },
  ],
  projects: [
    { label: "Summarize", command: "Summarize this project" },
    { label: "Trace term", command: "Trace term " },
    { label: "Question", command: "Show active question" },
    { label: "Follow-up", command: "Add follow-up for this project" },
    { label: "Note preview", command: "Save this to Obsidian" },
  ],
  tasks: [
    { label: "Add task", command: "Add task " },
    { label: "Plan day", command: "Plan my day" },
    { label: "Briefing", command: "Morning briefing" },
    { label: "Show tasks", command: "Show tasks" },
  ],
  notes: [
    { label: "Obsidian settings", command: "Obsidian settings" },
    { label: "Preview safety", command: "Save this to Obsidian" },
    { label: "Open notes", command: "Open notes" },
  ],
  settings: [
    { label: "Brain", command: "DeepSeek settings" },
    { label: "Voice", command: "Change voice" },
    { label: "Parsing", command: "Parser settings" },
    { label: "Obsidian", command: "Obsidian settings" },
    { label: "Privacy", command: "Privacy settings" },
  ],
};

export function CompanionQuickActions({ activeSurface, onSubmitCommand }: CompanionQuickActionsProps) {
  const actions = QUICK_ACTIONS[activeSurface] ?? [];
  if (!actions.length) return null;

  return (
    <div className="companion-actions" aria-label="Companion quick actions">
      {actions.map((action) => (
        <button
          type="button"
          key={`${activeSurface}-${action.label}`}
          className="companion-action-card companion-action-available"
          onClick={() => onSubmitCommand(action.command)}
        >
          <span className="companion-action-status">Route</span>
          <strong>{action.label}</strong>
          <small>{action.command.trim() || action.command}</small>
        </button>
      ))}
    </div>
  );
}
