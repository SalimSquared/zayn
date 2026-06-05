import type { ProjectResearchSourceRef } from "../../types";

interface SourceReferenceListProps {
  refs: ProjectResearchSourceRef[];
  compact?: boolean;
  onOpenSource?: (sourceId: string) => void;
  onUseInSynthesis?: (sourceId: string) => void;
}

function refKey(ref: ProjectResearchSourceRef, index: number): string {
  return [ref.source_id, ref.document_id, ref.segment_id, ref.location, index].filter(Boolean).join("-");
}

export function SourceReferenceList({
  refs,
  compact = false,
  onOpenSource,
  onUseInSynthesis,
}: SourceReferenceListProps) {
  if (refs.length === 0) return null;

  return (
    <div className={`source-reference-list${compact ? " source-reference-list--compact" : ""}`}>
      {refs.map((ref, index) => {
        const sourceId = ref.document_id || ref.source_id;
        return (
          <article className="source-reference-card" key={refKey(ref, index)}>
            <div className="source-reference-head">
              <div>
                <strong>{ref.source_title || "Untitled source"}</strong>
                <span>{[ref.role, ref.location].filter(Boolean).join(" · ") || "Source reference"}</span>
              </div>
              {typeof ref.rank === "number" && <span className="source-rank">#{ref.rank}</span>}
            </div>
            {ref.snippet && <p>{ref.snippet}</p>}
            {ref.note && <small>{ref.note}</small>}
            {(onOpenSource || onUseInSynthesis) && (
              <div className="source-reference-actions">
                {onOpenSource && (
                  <button type="button" className="btn-ghost" onClick={() => onOpenSource(sourceId)}>
                    Focus source
                  </button>
                )}
                {onUseInSynthesis && (
                  <button type="button" className="btn-ghost" onClick={() => onUseInSynthesis(sourceId)}>
                    Use in synthesis
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
