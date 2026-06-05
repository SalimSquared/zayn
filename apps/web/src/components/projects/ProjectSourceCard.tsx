import type { ProjectSourceSummary } from "../../types";

interface ProjectSourceCardProps {
  source: ProjectSourceSummary;
  active?: boolean;
  busy?: boolean;
  onFocus: (sourceId: string) => void;
  onRoleChange: (source: ProjectSourceSummary, role: string) => void;
  onTrace: (source: ProjectSourceSummary) => void;
  onCompare: (source: ProjectSourceSummary) => void;
  onUseInSynthesis: (source: ProjectSourceSummary) => void;
}

const SOURCE_ROLES = [
  ["core", "Core"],
  ["supporting", "Supporting"],
  ["background", "Background"],
  ["counterargument", "Counterargument"],
  ["primary_text", "Primary text"],
  ["reference", "Reference"],
  ["user_note", "User note"],
  ["unclassified", "Unclassified"],
];

function sourceMeta(source: ProjectSourceSummary): string {
  return [
    source.source_type,
    source.page_count ? `${source.page_count} pages` : "",
    source.parser ?? "",
  ].filter(Boolean).join(" · ");
}

function statusChips(source: ProjectSourceSummary): string[] {
  const chips = [];
  if (source.segment_count && source.segment_count > 0) chips.push(`${source.segment_count} snippets`);
  else chips.push("missing text");
  if (source.source_note_path) chips.push("source note");
  if (source.parser) chips.push("parsed");
  if (source.key_terms?.length) chips.push(`${source.key_terms.length} terms`);
  return chips;
}

export function ProjectSourceCard({
  source,
  active = false,
  busy = false,
  onFocus,
  onRoleChange,
  onTrace,
  onCompare,
  onUseInSynthesis,
}: ProjectSourceCardProps) {
  const description = source.short_description || source.rough_topic || "No source note has been extracted yet.";
  return (
    <article className={`project-source-card${active ? " active" : ""}`}>
      <div className="project-source-card-head">
        <div>
          <span className="field-label">{source.file_type || source.source_type || "Source"}</span>
          <h4>{source.title}</h4>
        </div>
        <span className="project-source-role">{(source.source_role || "unclassified").replace(/_/g, " ")}</span>
      </div>

      <p>{description}</p>

      <div className="project-source-meta">
        {sourceMeta(source) && <span>{sourceMeta(source)}</span>}
        {source.detected_author && <span>{source.detected_author}</span>}
      </div>

      <div className="project-source-status">
        {statusChips(source).map((chip) => (
          <span key={chip}>{chip}</span>
        ))}
      </div>

      {source.key_terms?.length ? (
        <div className="project-source-terms">
          {source.key_terms.slice(0, 5).map((term) => (
            <span key={term}>{term}</span>
          ))}
        </div>
      ) : null}

      <label className="settings-field compact project-source-role-field">
        <span className="field-label">Role</span>
        <select
          className="field"
          value={source.source_role || "unclassified"}
          onChange={(event) => onRoleChange(source, event.target.value)}
          disabled={busy}
        >
          {SOURCE_ROLES.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>

      <div className="project-source-card-actions">
        <button type="button" className="btn-secondary" onClick={() => onFocus(source.document_id)} disabled={busy}>
          Focus
        </button>
        <button type="button" className="btn-ghost" onClick={() => onTrace(source)} disabled={busy}>
          Trace term
        </button>
        <button type="button" className="btn-ghost" onClick={() => onCompare(source)} disabled={busy}>
          Compare
        </button>
        <button type="button" className="btn-ghost" onClick={() => onUseInSynthesis(source)} disabled={busy}>
          Use in synthesis
        </button>
      </div>

      {(source.project_source_path || source.original_filename) && (
        <small>{source.project_source_path || source.original_filename}</small>
      )}
    </article>
  );
}
