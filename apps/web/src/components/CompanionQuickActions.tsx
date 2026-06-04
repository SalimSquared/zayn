import type { ActiveSurface } from "../assistant/actionTypes";

interface CompanionQuickActionsProps {
  activeSurface: ActiveSurface;
  onSubmitCommand: (command: string) => void;
}

const QUICK_ACTIONS: Partial<Record<ActiveSurface, Array<{ label: string; command: string }>>> = {
  reader: [
    { label: "Summarize document", command: "Summarize current document" },
    { label: "Read aloud", command: "Read this aloud" },
    { label: "Ask about this document", command: "What is this document really about?" },
    { label: "Make reading task", command: "Add task from this reading" },
    { label: "Explain selection", command: "Explain this passage" },
    { label: "Save as note", command: "Save this to Obsidian" },
  ],
  projects: [
    { label: "Summarize project", command: "Summarize this project" },
    { label: "Trace term", command: "Trace term " },
    { label: "Compare sources", command: "Compare sources" },
    { label: "Find tensions", command: "Find tensions" },
    { label: "Create synthesis", command: "Create synthesis preview" },
  ],
  tasks: [
    { label: "Add task", command: "Add task " },
    { label: "Plan day", command: "Plan my day" },
    { label: "Briefing", command: "Morning briefing" },
    { label: "Show tasks", command: "Show tasks" },
  ],
  notes: [
    { label: "Create note preview", command: "Save this to Obsidian" },
    { label: "Open Obsidian settings", command: "Obsidian settings" },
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
    <div className="companion-actions companion-action-chips" aria-label="Companion quick actions">
      {actions.map((action) => (
        <button
          type="button"
          key={`${activeSurface}-${action.label}`}
          className="companion-action-chip"
          onClick={() => onSubmitCommand(action.command)}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}
