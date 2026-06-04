import type { ReaderPanelSection } from "./readerWorkspaceTypes";

interface ReaderToolRailProps {
  activeSection: ReaderPanelSection;
  isPanelExpanded: boolean;
  uploadDisabled: boolean;
  hasSelectedPassage: boolean;
  onTogglePanel: () => void;
  onSelectSection: (section: ReaderPanelSection) => void;
}

const TOOL_LABELS: Array<{ section: ReaderPanelSection; label: string }> = [
  { section: "library", label: "Library" },
  { section: "import", label: "Import" },
  { section: "passage", label: "Passage" },
  { section: "audio", label: "Audio" },
  { section: "notes", label: "Notes" },
  { section: "more", label: "More" },
];

export function ReaderToolRail({
  activeSection,
  isPanelExpanded,
  uploadDisabled,
  hasSelectedPassage,
  onTogglePanel,
  onSelectSection,
}: ReaderToolRailProps) {
  return (
    <div className="reader-sidepanel-rail" aria-label="Reader quick controls">
      <button
        type="button"
        className="reader-panel-toggle"
        onClick={onTogglePanel}
        aria-label={isPanelExpanded ? "Collapse Reader panel" : "Expand Reader panel"}
        aria-expanded={isPanelExpanded}
      >
        {isPanelExpanded ? "‹" : "›"}
      </button>
      {TOOL_LABELS.map(({ section, label }) => {
        const disabled = section === "import" && uploadDisabled;
        const className = [
          activeSection === section ? "active" : "",
          section === "passage" && hasSelectedPassage ? "has-selection" : "",
        ]
          .filter(Boolean)
          .join(" ");
        const title =
          section === "passage" && !hasSelectedPassage
            ? "No passage selected"
            : label;

        return (
          <button
            key={section}
            type="button"
            className={className}
            onClick={() => onSelectSection(section)}
            disabled={disabled}
            title={title}
          >
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
