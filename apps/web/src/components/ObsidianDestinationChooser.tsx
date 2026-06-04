import type { ObsidianNoteDestination, ObsidianNoteDestinationId } from "../types";

interface ObsidianDestinationChooserProps {
  destinations: ObsidianNoteDestination[];
  selectedDestination: ObsidianNoteDestinationId;
  onSelectDestination: (destination: ObsidianNoteDestinationId) => void;
}

export function ObsidianDestinationChooser({
  destinations,
  selectedDestination,
  onSelectDestination,
}: ObsidianDestinationChooserProps) {
  return (
    <div className="obsidian-destination-grid" role="radiogroup" aria-label="Obsidian note destination">
      {destinations.map((destination) => (
        <button
          key={destination.id}
          type="button"
          className={`obsidian-destination-card${selectedDestination === destination.id ? " is-selected" : ""}`}
          disabled={!destination.available}
          onClick={() => onSelectDestination(destination.id)}
          role="radio"
          aria-checked={selectedDestination === destination.id}
        >
          <span>{destination.label}</span>
          <p>{destination.available ? destination.description : destination.unavailableReason}</p>
          <small>{destination.available ? "Available" : "Needs context"}</small>
        </button>
      ))}
    </div>
  );
}
