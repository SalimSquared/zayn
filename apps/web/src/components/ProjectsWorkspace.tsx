import type { ParserStatusResponse, ZaynProject } from "../types";
import { ProjectWizard } from "./ProjectWizard";

interface ProjectsWorkspaceProps {
  parserStatus: ParserStatusResponse | null;
  onDocumentsChanged: () => Promise<void>;
  onActiveProjectChange?: (project: ZaynProject | null) => void;
  onProjectSaved?: (project: ZaynProject) => void;
}

export function ProjectsWorkspace({
  parserStatus,
  onDocumentsChanged,
  onActiveProjectChange,
  onProjectSaved,
}: ProjectsWorkspaceProps) {
  return (
    <main className="projects-workspace">
      <ProjectWizard
        parserStatus={parserStatus}
        isWorkspace={true}
        onClose={() => {}}
        onDocumentsChanged={onDocumentsChanged}
        onActiveProjectChange={onActiveProjectChange}
        onProjectSaved={onProjectSaved}
      />
    </main>
  );
}
