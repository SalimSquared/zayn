import type {
  ProjectResearchResult,
  ProjectResearchSourceRef,
  ProjectResearchTension,
  ProjectSynthesisPreviewResponse,
} from "../types";

interface ResearchActionResultCardProps {
  research?: ProjectResearchResult;
  synthesisPreview?: ProjectSynthesisPreviewResponse;
  compact?: boolean;
}

function titleFor(kind: string): string {
  if (kind === "project_summary") return "Project summary";
  if (kind === "trace_term") return "Trace results";
  if (kind === "relevant_sources") return "Relevant local sources";
  if (kind === "compare_sources") return "Source comparison";
  if (kind === "tensions") return "Possible tensions";
  return "Research result";
}

function refsFor(research?: ProjectResearchResult, synthesisPreview?: ProjectSynthesisPreviewResponse): ProjectResearchSourceRef[] {
  if (synthesisPreview?.source_refs?.length) return synthesisPreview.source_refs;
  if (!research) return [];
  return research.source_refs ?? research.sources ?? research.best_snippets ?? research.hits ?? [];
}

function tensionText(item: ProjectResearchTension | string): string {
  if (typeof item === "string") return item;
  return `${item.title}: ${item.description}`;
}

export function ResearchActionResultCard({ research, synthesisPreview, compact = false }: ResearchActionResultCardProps) {
  const refs = refsFor(research, synthesisPreview).slice(0, compact ? 3 : 6);
  const kind = research?.kind ?? (synthesisPreview ? "synthesis_preview" : "");
  const heading = synthesisPreview ? "Synthesis preview" : titleFor(kind);
  const summary = synthesisPreview
    ? `Preview only. Destination: ${synthesisPreview.destination_path}`
    : research?.summary ?? research?.coverage_note ?? "";
  const bullets =
    research?.key_points ??
    research?.agreements ??
    research?.why_relevant ??
    research?.differences ??
    research?.tensions?.map(tensionText) ??
    [];

  if (!research && !synthesisPreview) return null;

  return (
    <section className="research-result-card">
      <div className="research-result-head">
        <div>
          <span className="research-result-kicker">Source-grounded research</span>
          <h4>{heading}</h4>
        </div>
        {synthesisPreview && <span className="chip chip-soft">Preview only</span>}
      </div>

      {summary && <p className="research-result-summary">{summary}</p>}

      {bullets.length > 0 && (
        <ul className="research-result-list">
          {bullets.slice(0, compact ? 3 : 6).map((item, index) => (
            <li key={`${item}-${index}`}>{item}</li>
          ))}
        </ul>
      )}

      {refs.length > 0 && (
        <div className="research-source-list">
          {refs.map((ref, index) => (
            <article key={`${ref.source_title}-${ref.location}-${index}`} className="research-source-ref">
              <div>
                <strong>{ref.source_title || "Untitled source"}</strong>
                <span>{[ref.role, ref.location].filter(Boolean).join(" · ")}</span>
              </div>
              {ref.snippet && <p>{ref.snippet}</p>}
            </article>
          ))}
        </div>
      )}

      {(research?.coverage_note || synthesisPreview?.warnings?.length) && (
        <small className="research-coverage-note">
          {research?.coverage_note ?? synthesisPreview?.warnings?.join("; ")}
        </small>
      )}

      {research?.next_actions?.length ? (
        <div className="research-next-actions">
          {research.next_actions.slice(0, 4).map((item) => (
            <span key={item}>{item}</span>
          ))}
        </div>
      ) : null}
    </section>
  );
}
