import type { ProjectContextPackResponse, ProjectMemoryObject, ProjectMemoryProposal, ZaynProject } from "../../types";

interface ProjectResearchOverviewProps {
  project: ZaynProject;
  projectMemory: ProjectMemoryObject[];
  memoryProposals: ProjectMemoryProposal[];
  contextPackState: ProjectContextPackResponse["state"];
  busy?: boolean;
  onSummarize: () => void;
  onTrace: () => void;
  onRelevantSources: () => void;
  onCompare: () => void;
  onTensions: () => void;
  onSynthesisPreview: () => void;
  onMapPreview: () => void;
}

function roleBreakdown(project: ZaynProject): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const source of project.source_summaries) {
    const role = (source.source_role || "unclassified").replace(/_/g, " ");
    counts.set(role, (counts.get(role) ?? 0) + 1);
  }
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
}

export function ProjectResearchOverview({
  project,
  projectMemory,
  memoryProposals,
  contextPackState,
  busy = false,
  onSummarize,
  onTrace,
  onRelevantSources,
  onCompare,
  onTensions,
  onSynthesisPreview,
  onMapPreview,
}: ProjectResearchOverviewProps) {
  const pendingMemory = memoryProposals.filter((item) => item.status === "pending").length;
  const roles = roleBreakdown(project);

  return (
    <section className="project-research-overview">
      <div className="project-research-overview-main">
        <span className="field-label">Research command center</span>
        <h3>{project.title}</h3>
        <p>{project.active_question || project.purpose_raw || project.description || "No active research question has been saved yet."}</p>
      </div>

      <div className="project-research-stats">
        <span><strong>{project.source_summaries.length}</strong> sources</span>
        <span><strong>{projectMemory.length}</strong> memory</span>
        <span><strong>{pendingMemory}</strong> pending</span>
        <span><strong>{contextPackState}</strong> context</span>
      </div>

      {roles.length > 0 && (
        <div className="project-role-breakdown">
          {roles.slice(0, 6).map(([role, count]) => (
            <span key={role}>{role} · {count}</span>
          ))}
        </div>
      )}

      <div className="project-next-actions" aria-label="Project research actions">
        <button type="button" className="btn-secondary" onClick={onSummarize} disabled={busy}>
          Summarize project
        </button>
        <button type="button" className="btn-secondary" onClick={onTrace} disabled={busy}>
          Trace term
        </button>
        <button type="button" className="btn-secondary" onClick={onRelevantSources} disabled={busy}>
          Relevant sources
        </button>
        <button type="button" className="btn-secondary" onClick={onCompare} disabled={busy}>
          Compare
        </button>
        <button type="button" className="btn-secondary" onClick={onTensions} disabled={busy}>
          Find tensions
        </button>
        <button type="button" className="btn-secondary" onClick={onSynthesisPreview} disabled={busy}>
          Synthesis preview
        </button>
        <button type="button" className="btn-ghost" onClick={onMapPreview} disabled={busy}>
          Project Map preview
        </button>
      </div>
    </section>
  );
}
