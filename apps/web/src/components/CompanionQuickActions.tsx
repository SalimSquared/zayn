import type { ActiveSurface, ContextSnapshot } from "../assistant/actionTypes";

interface CompanionQuickActionsProps {
  activeSurface: ActiveSurface;
  snapshot: ContextSnapshot;
  onSubmitCommand: (command: string) => void;
}

type QuickAction = { label: string; command: string };

const HOME_ACTIONS: QuickAction[] = [
  { label: "Plan my day", command: "Plan my day" },
  { label: "Open Reader", command: "Open reader" },
  { label: "Open Projects", command: "Open projects" },
  { label: "Morning briefing", command: "Morning briefing" },
];

const READER_LIBRARY_ACTIONS: QuickAction[] = [
  { label: "Import PDF", command: "Import PDF" },
  { label: "Import text", command: "Import text" },
  { label: "Ask about reading", command: "What can I do in Reader?" },
];

const READER_DOCUMENT_ACTIONS: QuickAction[] = [
    { label: "Summarize document", command: "Summarize current document" },
    { label: "Read aloud", command: "Read this aloud" },
    { label: "Ask about this document", command: "What is this document really about?" },
    { label: "Make reading task", command: "Add task from this reading" },
];

const READER_SELECTION_ACTIONS: QuickAction[] = [
    { label: "Explain selection", command: "Explain this passage" },
    { label: "Read selection", command: "Read selected text aloud" },
    { label: "Save as note", command: "Save this to Obsidian" },
    { label: "Add follow-up", command: "Add task from this reading" },
];

const QUICK_ACTIONS: Partial<Record<ActiveSurface, QuickAction[]>> = {
  home: HOME_ACTIONS,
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

export function CompanionQuickActions({
  activeSurface,
  snapshot,
  onSubmitCommand,
}: CompanionQuickActionsProps) {
  const actions =
    activeSurface === "reader"
      ? snapshot.hasUsableSelection
        ? READER_SELECTION_ACTIONS
        : snapshot.hasActiveDocument
          ? READER_DOCUMENT_ACTIONS
          : READER_LIBRARY_ACTIONS
      : QUICK_ACTIONS[activeSurface] ?? [];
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
