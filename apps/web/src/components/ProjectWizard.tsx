import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import {
  archiveProject,
  acceptProjectMemoryProposal,
  applyProjectMap,
  applyProjectSynthesis,
  compareProjectSources,
  createProject,
  createProjectConversation,
  deleteProjectConversation,
  finalizeProject,
  findRelevantProjectSources,
  findProjectTensions,
  generateProjectInstructions,
  getProjectContextPack,
  getProjectMemory,
  getProjectConversationMessages,
  importDocument,
  importTextDocument,
  listProjects,
  listProjectMemoryProposals,
  listProjectConversations,
  previewProjectMap,
  previewProjectSynthesis,
  proposeProjectMemoryFromConversation,
  rebuildProjectContextPack,
  rejectProjectMemoryProposal,
  saveProjectInstructions,
  sendProjectConversationMessage,
  summarizeProjectState,
  traceProjectTerm,
  updateProjectActiveQuestion,
  updateProjectSourceRole,
} from "../api/client";
import { KnowledgeWeaveModal } from "./KnowledgeWeaveModal";
import { ResearchActionResultCard } from "./ResearchActionResultCard";
import { ProjectResearchOverview } from "./projects/ProjectResearchOverview";
import { ProjectSourceCard } from "./projects/ProjectSourceCard";
import { messageOf } from "../format";
import type {
  ParserStatusResponse,
  ProjectInstructionMode,
  ProjectSourceSummary,
  ConversationMessage,
  ProjectMemoryObject,
  ProjectMemoryProposal,
  ProjectResearchResult,
  ProjectSynthesisPreviewResponse,
  ZaynConversation,
  ZaynProject,
} from "../types";

interface ProjectWizardProps {
  parserStatus: ParserStatusResponse | null;
  isWorkspace?: boolean;
  onClose: () => void;
  onDocumentsChanged: () => Promise<void>;
  onActiveProjectChange?: (project: ZaynProject | null) => void;
  onProjectSaved?: (project: ZaynProject) => void;
}

type WizardStep = "name" | "sources" | "purpose" | "preview" | "view";

function sourceMeta(source: ProjectSourceSummary): string {
  const parts = [
    source.source_type,
    source.page_count ? `${source.page_count} pages` : "",
    source.parser ?? "",
  ].filter(Boolean);
  return parts.join(" · ");
}

function localInstructionDraft(project: ZaynProject | null, purpose: string): string {
  const title = project?.title || "this project";
  const sources = project?.source_summaries ?? [];
  const sourceList = sources.length
    ? sources.map((source) => `- ${source.title} (${sourceMeta(source) || "source"})`).join("\n")
    : "- No starting sources yet.";
  return `# Instructions

## Project Purpose

Project: ${title}

${purpose.trim()}

## Intended Output

This project should help Salim build clear understanding, useful Obsidian notes, and source-grounded outputs from the project sources.

## Starting Sources

${sourceList}

## How Zayn Should Help

- Treat this project as a scoped research and note-making workspace.
- Keep project-specific memory separate from Salim's general personal context and learning profiles.
- Use source-grounded reasoning and make clear what comes from a source versus interpretation.
- Turn useful conversations into clean, durable Obsidian notes instead of raw chat dumps.
- Suggest notes, claim maps, glossaries, and questions only when they are useful.
- Ask for confirmation before creating global knowledge notes or changing important files.

## How Zayn Should Use Sources

- Prefer project sources over general memory.
- Cite or name the source used.
- Distinguish source claims from synthesis.

## How Zayn Should Answer Questions

- Explain difficult terms clearly.
- Compare sources when relevant.
- Preserve nuance and mark inference clearly.

## How Zayn Should Create Obsidian Notes

- Use source-local notes for source-specific insights.
- Use project synthesis notes for cross-source patterns.
- Use universal knowledge notes for reusable terms and concepts.

## Important Distinctions to Preserve

- Source evidence versus interpretation.
- Source-specific notes versus project synthesis.
- Project memory versus general personal context.

## Things to Avoid

- Do not silently rewrite project memory in v1.
- Do not create global knowledge notes without confirmation.
- Do not dump raw chat into Obsidian.

## Preferred Outputs

- Source notes, glossaries, claim maps, summaries, bridge notes, and open questions.

## Memory Update Rules

- Suggest memory updates after substantial conversations.
- Do not silently rewrite project memory in v1.

## Source-Grounding Rules

- Name the project source when possible.
- Say when a source is not parsed or indexed enough.`;
}

export function ProjectWizard({
  parserStatus,
  isWorkspace,
  onClose,
  onDocumentsChanged,
  onActiveProjectChange,
  onProjectSaved,
}: ProjectWizardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [projects, setProjects] = useState<ZaynProject[]>([]);
  const [project, setProject] = useState<ZaynProject | null>(null);
  const [step, setStep] = useState<WizardStep>("name");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [purpose, setPurpose] = useState("");
  const [instructionMode, setInstructionMode] =
    useState<ProjectInstructionMode>("generated");
  const [customInstructions, setCustomInstructions] = useState("");
  const [preview, setPreview] = useState("");
  const [warning, setWarning] = useState<string | null>(null);
  const [textTitle, setTextTitle] = useState("");
  const [textSource, setTextSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [projectConversations, setProjectConversations] = useState<ZaynConversation[]>([]);
  const [activeProjectConversationId, setActiveProjectConversationId] = useState<string | null>(null);
  const [projectMessages, setProjectMessages] = useState<ConversationMessage[]>([]);
  const [projectQuestion, setProjectQuestion] = useState("");
  const [activeSourceId, setActiveSourceId] = useState<string>("all");
  const [activeQuestionDraft, setActiveQuestionDraft] = useState("");
  const [projectMemory, setProjectMemory] = useState<ProjectMemoryObject[]>([]);
  const [memoryProposals, setMemoryProposals] = useState<ProjectMemoryProposal[]>([]);
  const [mapPreview, setMapPreview] = useState("");
  const [toolOutput, setToolOutput] = useState("");
  const [toolResearch, setToolResearch] = useState<ProjectResearchResult | null>(null);
  const [traceTerm, setTraceTerm] = useState("");
  const [toolQuestion, setToolQuestion] = useState("");
  const [contextPackState, setContextPackState] = useState<"missing" | "current" | "stale">("missing");
  const [synthesisGoal, setSynthesisGoal] = useState("");
  const [synthesisPreview, setSynthesisPreview] = useState<ProjectSynthesisPreviewResponse | null>(null);
  const [weaveMessage, setWeaveMessage] = useState<ConversationMessage | null>(null);

  useEffect(() => {
    listProjects()
      .then((response) => setProjects(response.projects))
      .catch(() => {});
  }, []);

  const canCreate = title.trim().length > 1 && !busy;
  const canPreview =
    !busy &&
    purpose.trim().length > 0 &&
    (instructionMode === "generated" || customInstructions.trim().length > 0);
  const mistralReady = parserStatus?.mistral_ocr.available ?? false;
  const sourceCount = project?.source_summaries.length ?? 0;

  useEffect(() => {
    onActiveProjectChange?.(project?.status === "active" ? project : null);
    return () => onActiveProjectChange?.(null);
  }, [onActiveProjectChange, project]);

  const existingProjectOptions = useMemo(
    () => projects.filter((item) => item.status === "active"),
    [projects],
  );

  async function openProject(item: ZaynProject) {
    setProject(item);
    setTitle(item.title);
    setDescription(item.description);
    setPurpose(item.purpose_raw);
    setCustomInstructions(item.instructions);
    setInstructionMode(item.instructions_mode);
    setPreview(item.instructions);
    setActiveQuestionDraft(item.active_question ?? "");
    setStep("view");
    await loadProjectConversations(item.project_id);
    await loadProjectMemory(item.project_id);
    await loadContextPack(item.project_id);
  }

  async function loadContextPack(projectId: string) {
    try {
      const response = await getProjectContextPack(projectId);
      setContextPackState(response.state);
    } catch {
      setContextPackState("missing");
    }
  }

  async function loadProjectMemory(projectId: string) {
    try {
      const [memoryResponse, proposalsResponse] = await Promise.all([
        getProjectMemory(projectId),
        listProjectMemoryProposals(projectId),
      ]);
      setProjectMemory(memoryResponse.memory);
      setMemoryProposals(proposalsResponse.proposals);
    } catch {
      setProjectMemory([]);
      setMemoryProposals([]);
    }
  }

  async function loadProjectConversations(projectId: string) {
    try {
      const response = await listProjectConversations(projectId);
      setProjectConversations(response.conversations);
      const next = response.conversations[0]?.id ?? null;
      setActiveProjectConversationId(next);
      if (next) {
        const messages = await getProjectConversationMessages(projectId, next);
        setProjectMessages(messages.messages);
      } else {
        setProjectMessages([]);
      }
    } catch {
      setProjectConversations([]);
      setProjectMessages([]);
      setActiveProjectConversationId(null);
    }
  }

  async function selectProjectConversation(conversationId: string) {
    if (!project || !conversationId) return;
    setActiveProjectConversationId(conversationId);
    const response = await getProjectConversationMessages(project.project_id, conversationId);
    setProjectMessages(response.messages);
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!canCreate) return;
    setBusy(true);
    setError(null);
    try {
      const response = await createProject({
        title: title.trim(),
        description: description.trim(),
      });
      setProject(response.project);
      setActiveQuestionDraft(response.project.active_question ?? "");
      setProjects((current) => [response.project, ...current]);
      setProjectConversations([]);
      setProjectMessages([]);
      setActiveProjectConversationId(null);
      setStep("sources");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!project || files.length === 0) return;
    setBusy(true);
    setError(null);
    setWarning(null);
    try {
      let latest = project;
      for (const file of files) {
        const imported = await importDocument(file, "auto", project.project_id);
        latest = {
          ...latest,
          source_ids: [...new Set([...latest.source_ids, imported.document_id])],
        };
      }
      await onDocumentsChanged();
      const refreshed = await listProjects();
      setProjects(refreshed.projects);
      setProject(refreshed.projects.find((item) => item.project_id === project.project_id) ?? latest);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleImportText() {
    if (!project || textSource.trim().length < 12) return;
    setBusy(true);
    setError(null);
    try {
      await importTextDocument({
        title: textTitle.trim() || undefined,
        text: textSource.trim(),
        project_id: project.project_id,
      });
      setTextTitle("");
      setTextSource("");
      await onDocumentsChanged();
      const refreshed = await listProjects();
      setProjects(refreshed.projects);
      setProject(refreshed.projects.find((item) => item.project_id === project.project_id) ?? project);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function handlePreview() {
    if (!project || !canPreview) return;
    setBusy(true);
    setError(null);
    setWarning(null);
    try {
      if (instructionMode === "exact") {
        setPreview(customInstructions.trim());
        setStep("preview");
        return;
      }
      const response = await generateProjectInstructions(project.project_id, purpose.trim());
      setPreview(response.instructions);
      setWarning(response.warning ?? null);
      setStep("preview");
    } catch {
      setPreview(localInstructionDraft(project, purpose));
      setWarning("Zayn could not reach the configured assistant provider, so this is a local draft.");
      setStep("preview");
    } finally {
      setBusy(false);
    }
  }

  async function handleSave() {
    if (!project || !preview.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const response = await saveProjectInstructions(project.project_id, {
        instructions: preview.trim(),
        purpose_raw: purpose.trim(),
        mode: instructionMode,
      });
      setProject(response.project);
      setActiveQuestionDraft(response.project.active_question ?? "");
      onProjectSaved?.(response.project);
      await loadProjectConversations(response.project.project_id);
      await loadProjectMemory(response.project.project_id);
      setStep("view");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleFinalize() {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      const response = await finalizeProject(project.project_id);
      setProject(response.project);
      setActiveQuestionDraft(response.project.active_question ?? "");
      onProjectSaved?.(response.project);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleArchive() {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      const response = await archiveProject(project.project_id);
      setProject(response.project);
      setProjects((current) => current.filter((item) => item.project_id !== project.project_id));
      onProjectSaved?.(response.project);
      setStep("name");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function copyProjectPath() {
    if (!project) return;
    try {
      await navigator.clipboard.writeText(project.vault_path);
      setWarning("Project path copied.");
    } catch {
      setWarning(project.vault_path);
    }
  }

  async function newProjectChat() {
    if (!project) return;
    setChatBusy(true);
    setError(null);
    try {
      const response = await createProjectConversation(project.project_id, {
        active_document_id: activeSourceId === "all" ? null : activeSourceId,
      });
      setProjectConversations((current) => [response.conversation, ...current]);
      setActiveProjectConversationId(response.conversation.id);
      setProjectMessages([]);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setChatBusy(false);
    }
  }

  async function removeProjectChat() {
    if (!project || !activeProjectConversationId) return;
    setChatBusy(true);
    setError(null);
    try {
      await deleteProjectConversation(project.project_id, activeProjectConversationId);
      const remaining = projectConversations.filter((item) => item.id !== activeProjectConversationId);
      setProjectConversations(remaining);
      const next = remaining[0]?.id ?? null;
      setActiveProjectConversationId(next);
      if (next) {
        const response = await getProjectConversationMessages(project.project_id, next);
        setProjectMessages(response.messages);
      } else {
        setProjectMessages([]);
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setChatBusy(false);
    }
  }

  async function submitProjectQuestion(event: FormEvent) {
    event.preventDefault();
    if (!project || !projectQuestion.trim() || chatBusy) return;
    setChatBusy(true);
    setError(null);
    try {
      let conversationId = activeProjectConversationId;
      if (!conversationId) {
        const created = await createProjectConversation(project.project_id, {
          active_document_id: activeSourceId === "all" ? null : activeSourceId,
        });
        conversationId = created.conversation.id;
        setProjectConversations((current) => [created.conversation, ...current]);
        setActiveProjectConversationId(conversationId);
      }
      const question = projectQuestion.trim();
      setProjectQuestion("");
      const response = await sendProjectConversationMessage(project.project_id, conversationId, {
        question,
        mode: "ask",
        conversation_id: conversationId,
        active_document_id: activeSourceId === "all" ? null : activeSourceId,
      });
      setProjectMessages(response.messages ?? []);
      if (response.conversation) {
        setProjectConversations((current) => {
          const without = current.filter((item) => item.id !== response.conversation!.id);
          return [response.conversation!, ...without];
        });
      }
      await loadProjectMemory(project.project_id);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setChatBusy(false);
    }
  }

  async function saveActiveQuestion() {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      const response = await updateProjectActiveQuestion(project.project_id, activeQuestionDraft);
      setProject(response.project);
      onProjectSaved?.(response.project);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function changeSourceRole(source: ProjectSourceSummary, role: string) {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      const response = await updateProjectSourceRole(project.project_id, source.document_id, role);
      setProject(response.project);
      onProjectSaved?.(response.project);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  function focusSource(sourceId: string) {
    setActiveSourceId(sourceId);
    setWarning("Source focused for project chat and research tools.");
  }

  function prepareTraceForSource(source: ProjectSourceSummary) {
    setActiveSourceId(source.document_id);
    setTraceTerm(source.key_terms?.[0] ?? source.rough_topic ?? "");
    setWarning("Source focused. Add or adjust a term, then run Trace.");
  }

  function prepareCompareForSource(source: ProjectSourceSummary) {
    setActiveSourceId(source.document_id);
    setToolQuestion(project?.active_question ?? "");
    setWarning("Source focused for comparison. Add a lens if useful, then run Compare.");
  }

  function prepareSynthesisForSource(source: ProjectSourceSummary) {
    setActiveSourceId(source.document_id);
    setSynthesisGoal(project?.active_question || source.rough_topic || `Synthesize ${source.title}`);
    setWarning("Source focused for synthesis preview. Nothing will be written until you apply a preview.");
  }

  async function proposeMemory() {
    if (!project || !activeProjectConversationId) return;
    setBusy(true);
    setError(null);
    try {
      await proposeProjectMemoryFromConversation(project.project_id, activeProjectConversationId);
      await loadProjectMemory(project.project_id);
      setWarning("Memory proposal created. Review it before accepting.");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function acceptMemory(proposal: ProjectMemoryProposal) {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      await acceptProjectMemoryProposal(project.project_id, proposal.proposal_id);
      await loadProjectMemory(project.project_id);
      setWarning("Accepted memory was synced to Working Memory.md.");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function rejectMemory(proposal: ProjectMemoryProposal) {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      await rejectProjectMemoryProposal(project.project_id, proposal.proposal_id);
      await loadProjectMemory(project.project_id);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function buildMapPreview() {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      const response = await previewProjectMap(project.project_id, project.active_question ?? "");
      setMapPreview(response.markdown);
      setWarning(response.warnings[0] ?? "Project map preview ready.");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveProjectMap() {
    if (!project || !mapPreview.trim()) return;
    const confirmed = window.confirm("Apply this Project Map preview to Obsidian now?");
    if (!confirmed) return;
    setBusy(true);
    setError(null);
    try {
      await applyProjectMap(project.project_id, mapPreview);
      setWarning("Project Map.md was applied after confirmation.");
      await loadContextPack(project.project_id);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function runSummarizeProject() {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      const response = await summarizeProjectState(project.project_id);
      setToolOutput(response.markdown);
      setToolResearch(response.research ?? null);
      setSynthesisPreview(null);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function runTraceTerm() {
    if (!project || !traceTerm.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const response = await traceProjectTerm(project.project_id, traceTerm.trim());
      setToolOutput(response.markdown);
      setToolResearch(response.research ?? null);
      setSynthesisPreview(null);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function runRelevantSources() {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      const response = await findRelevantProjectSources(project.project_id, {
        question: toolQuestion || project.active_question,
        term: traceTerm.trim() || undefined,
        source_ids: activeSourceId === "all" ? [] : [activeSourceId],
      });
      setToolOutput(response.markdown);
      setToolResearch(response.research ?? null);
      setSynthesisPreview(null);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function runCompareSources() {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      const response = await compareProjectSources(project.project_id, {
        question: toolQuestion,
        source_ids: activeSourceId === "all" ? [] : [activeSourceId],
      });
      setToolOutput(response.markdown);
      setToolResearch(response.research ?? null);
      setSynthesisPreview(null);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function runFindTensions() {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      const response = await findProjectTensions(project.project_id, {
        question: toolQuestion,
        source_ids: activeSourceId === "all" ? [] : [activeSourceId],
      });
      setToolOutput(response.markdown);
      setToolResearch(response.research ?? null);
      setSynthesisPreview(null);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function rebuildContextPackNow() {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      const response = await rebuildProjectContextPack(project.project_id);
      setContextPackState(response.state);
      setWarning("Project context pack rebuilt.");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function makeSynthesisPreview() {
    if (!project) return;
    setBusy(true);
    setError(null);
    try {
      const response = await previewProjectSynthesis(project.project_id, {
        user_goal: synthesisGoal || toolQuestion || project.active_question,
        source_ids: activeSourceId === "all" ? [] : [activeSourceId],
      });
      setSynthesisPreview(response);
      setToolOutput(response.markdown);
      setToolResearch(null);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveSynthesis() {
    if (!project || !synthesisPreview) return;
    const confirmed = window.confirm(`Apply this synthesis preview to ${synthesisPreview.destination_path}?`);
    if (!confirmed) return;
    setBusy(true);
    setError(null);
    try {
      await applyProjectSynthesis(project.project_id, {
        title: synthesisPreview.title,
        destination_path: synthesisPreview.destination_path,
        markdown: toolOutput || synthesisPreview.markdown,
      });
      setWarning("Project synthesis was applied after confirmation.");
      await loadContextPack(project.project_id);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  function contextTraceLine(message: ConversationMessage): string {
    const trace = message.metadata?.context_trace as Record<string, unknown> | undefined;
    if (!trace) return "";
    const parts = [];
    if (trace.project_instructions_used) parts.push("instructions");
    if (trace.project_working_memory_used) parts.push("memory");
    const sourceCount = Number(trace.project_sources_count || 0);
    const segmentCount = Number(trace.source_segments_count || 0);
    const knowledgeCount = Number(trace.knowledge_notes_count || 0);
    if (sourceCount) parts.push(`${sourceCount} sources`);
    if (segmentCount) parts.push(`${segmentCount} segments`);
    if (knowledgeCount) parts.push(`${knowledgeCount} knowledge notes`);
    return parts.length ? `Used ${parts.join(", ")}` : "";
  }

  const wizardContent = (
      <section
        className={isWorkspace ? "project-workspace-main" : "modal project-wizard-modal"}
        role={isWorkspace ? "region" : "dialog"}
        aria-modal={isWorkspace ? undefined : "true"}
        aria-labelledby="project-wizard-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <h2 id="project-wizard-title" className="modal-title">
              Zayn Projects
            </h2>
            <p className="document-tool-subtitle">
              Create a scoped research workspace with its own instructions and source index.
            </p>
          </div>
          {!isWorkspace && (
            <button
              type="button"
              className="modal-close"
              onClick={onClose}
              aria-label="Close"
              disabled={busy}
            >
              ×
            </button>
          )}
        </div>

        <div className="modal-body project-wizard-body">
          <div className="project-stepper" aria-label="Project creation progress">
            {(["name", "sources", "purpose", "preview", "view"] as WizardStep[]).map((item, index) => (
              <span
                key={item}
                className={`project-step ${step === item ? "active" : ""}`}
              >
                {index + 1}. {item === "name" ? "Name" : item === "sources" ? "Sources" : item === "purpose" ? "Instructions" : item === "preview" ? "Preview" : "Project"}
              </span>
            ))}
          </div>

          {step === "name" && (
            <form className="project-pane" onSubmit={handleCreate}>
              <label className="settings-field">
                <span className="field-label">Project name</span>
                <input
                  className="field"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Name this research project"
                  autoFocus
                />
              </label>
              <label className="settings-field">
                <span className="field-label">Description</span>
                <textarea
                  className="field project-small-textarea"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Optional short description"
                />
              </label>
              {existingProjectOptions.length > 0 && (
                <div className="project-existing-list">
                  <span className="field-label">Existing projects</span>
                  {existingProjectOptions.slice(0, 5).map((item) => (
                    <button
                      key={item.project_id}
                      type="button"
                      className="project-existing-item"
                      onClick={() => void openProject(item)}
                    >
                      <span>{item.title}</span>
                      <small>{item.source_ids.length} source{item.source_ids.length === 1 ? "" : "s"}</small>
                    </button>
                  ))}
                </div>
              )}
              <div className="modal-foot project-foot-inline">
                <button type="submit" className="btn-primary" disabled={!canCreate}>
                  {busy ? "Creating…" : "Create Project"}
                </button>
              </div>
            </form>
          )}

          {step === "sources" && project && (
            <div className="project-pane">
              <div className="project-context-card">
                <span className="field-label">Project</span>
                <strong>{project.title}</strong>
                <small>{project.vault_path}</small>
              </div>
              <div className="project-source-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busy}
                >
                  {busy ? "Importing…" : "Upload PDFs"}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  hidden
                  onChange={handleFileChange}
                />
                <span className="project-muted">
                  Uses Advanced Auto by default. Cloud OCR can be run section-by-section later.
                  {!mistralReady ? " Mistral OCR is not configured." : ""}
                </span>
              </div>
              <div className="project-text-import">
                <label className="settings-field">
                  <span className="field-label">Optional pasted text source</span>
                  <input
                    className="field"
                    value={textTitle}
                    onChange={(event) => setTextTitle(event.target.value)}
                    placeholder="Title"
                    disabled={busy}
                  />
                </label>
                <textarea
                  className="field project-source-textarea"
                  value={textSource}
                  onChange={(event) => setTextSource(event.target.value)}
                  placeholder="Paste a short source or excerpt..."
                  disabled={busy}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleImportText}
                  disabled={busy || textSource.trim().length < 12}
                >
                  Add Text Source
                </button>
              </div>
              <div className="project-source-list">
                <div className="library-head">
                  <span>Source intake</span>
                  <span className="library-count">{sourceCount}</span>
                </div>
                {sourceCount === 0 ? (
                  <p className="empty-mini">Upload a starting source, or continue with an empty project.</p>
                ) : (
                  project.source_summaries.map((source) => (
                    <div className="project-source-item" key={source.document_id}>
                      <strong>{source.title}</strong>
                      <span>{sourceMeta(source)}</span>
                      <small>{source.original_filename}</small>
                    </div>
                  ))
                )}
              </div>
              <div className="modal-foot project-foot-inline">
                <button type="button" className="btn-secondary" onClick={() => setStep("name")} disabled={busy}>
                  Back
                </button>
                <button type="button" className="btn-primary" onClick={() => setStep("purpose")} disabled={busy}>
                  Continue
                </button>
              </div>
            </div>
          )}

          {step === "purpose" && project && (
            <div className="project-pane">
              <label className="settings-field">
                <span className="field-label">What do you want this project to help you do?</span>
                <textarea
                  className="field project-purpose-textarea"
                  value={purpose}
                  onChange={(event) => setPurpose(event.target.value)}
                  placeholder="Understand these sources deeply, make Obsidian notes, write an essay, build an argument map, compare documents, prepare lectures, study for class, or build a research plan..."
                  disabled={busy}
                  autoFocus
                />
              </label>
              <div className="project-mode-row">
                <button
                  type="button"
                  className={`project-mode-card ${instructionMode === "generated" ? "active" : ""}`}
                  onClick={() => setInstructionMode("generated")}
                >
                  <strong>Generate instructions</strong>
                  <span>Zayn turns your explanation into a strong project brief.</span>
                </button>
                <button
                  type="button"
                  className={`project-mode-card ${instructionMode === "exact" ? "active" : ""}`}
                  onClick={() => setInstructionMode("exact")}
                >
                  <strong>Use exact instructions</strong>
                  <span>Zayn saves your custom instructions as written.</span>
                </button>
              </div>
              {instructionMode === "exact" && (
                <label className="settings-field">
                  <span className="field-label">Custom instructions</span>
                  <textarea
                    className="field project-purpose-textarea"
                    value={customInstructions}
                    onChange={(event) => setCustomInstructions(event.target.value)}
                    placeholder="Paste the exact project instructions to save."
                    disabled={busy}
                  />
                </label>
              )}
              <div className="modal-foot project-foot-inline">
                <button type="button" className="btn-secondary" onClick={() => setStep("sources")} disabled={busy}>
                  Back
                </button>
                <button type="button" className="btn-primary" onClick={handlePreview} disabled={!canPreview}>
                  {busy ? "Preparing…" : "Preview Instructions"}
                </button>
              </div>
            </div>
          )}

          {step === "preview" && project && (
            <div className="project-pane">
              <div className="project-preview-head">
                <div>
                  <span className="field-label">Instruction preview</span>
                  <strong>{project.title}</strong>
                </div>
                <button type="button" className="btn-secondary" onClick={() => setStep("purpose")} disabled={busy}>
                  Edit
                </button>
              </div>
              {warning && <p className="settings-hint">{warning}</p>}
              <textarea
                className="field project-preview-textarea"
                value={preview}
                onChange={(event) => setPreview(event.target.value)}
                disabled={busy}
              />
              <div className="project-path-list">
                <span>{project.project_note_path}</span>
                <span>{project.instructions_path}</span>
                <span>{project.sources_index_path}</span>
                <span>{project.working_memory_path}</span>
              </div>
              <div className="modal-foot project-foot-inline">
                <button type="button" className="btn-secondary" onClick={() => setStep("purpose")} disabled={busy}>
                  Back
                </button>
                <button type="button" className="btn-primary" onClick={handleSave} disabled={busy || !preview.trim()}>
                  {busy ? "Saving…" : "Save Project"}
                </button>
              </div>
            </div>
          )}

          {step === "view" && project && (
            <div className="project-pane">
              <ProjectResearchOverview
                project={project}
                projectMemory={projectMemory}
                memoryProposals={memoryProposals}
                contextPackState={contextPackState}
                busy={busy}
                onSummarize={runSummarizeProject}
                onTrace={() => {
                  setWarning("Add a term in Project Tools, then run Trace.");
                }}
                onRelevantSources={runRelevantSources}
                onCompare={runCompareSources}
                onTensions={runFindTensions}
                onSynthesisPreview={makeSynthesisPreview}
                onMapPreview={buildMapPreview}
              />

              <div className="project-hub-grid">
                <div className="project-context-card">
                  <span className="field-label">Active question</span>
                  <p className="project-preview-snippet">
                    {project.active_question || "No active research question has been saved yet."}
                  </p>
                </div>
                <div className="project-context-card">
                  <span className="field-label">Obsidian preview paths</span>
                  <strong>{project.vault_path}</strong>
                  <small>{project.project_note_path}</small>
                  <div className="project-chat-actions">
                    <button type="button" className="btn-secondary" onClick={copyProjectPath}>
                      Copy Path
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => {
                        setPreview(project.instructions);
                        setCustomInstructions(project.instructions);
                        setStep("purpose");
                      }}
                    >
                      Edit Instructions
                    </button>
                  </div>
                </div>
              </div>

              <section className="project-source-section">
                <div className="project-section-head">
                  <div>
                    <span className="field-label">Sources</span>
                    <strong>{sourceCount} source{sourceCount === 1 ? "" : "s"} in this project</strong>
                  </div>
                  <button type="button" className="btn-secondary" onClick={() => setStep("sources")} disabled={busy}>
                    Add Source
                  </button>
                </div>
                {sourceCount === 0 ? (
                  <p className="empty-mini">No sources have been added yet. Add one source to unlock source-grounded comparisons and tensions.</p>
                ) : (
                  <div className="project-source-grid">
                    {project.source_summaries.map((source) => (
                      <ProjectSourceCard
                        key={source.document_id}
                        source={source}
                        active={activeSourceId === source.document_id}
                        busy={busy}
                        onFocus={focusSource}
                        onRoleChange={(item, role) => void changeSourceRole(item, role)}
                        onTrace={prepareTraceForSource}
                        onCompare={prepareCompareForSource}
                        onUseInSynthesis={prepareSynthesisForSource}
                      />
                    ))}
                  </div>
                )}
              </section>

              <div className="project-hub-grid">
                <div className="project-context-card">
                  <span className="field-label">Active question</span>
                  <textarea
                    className="field project-small-textarea"
                    value={activeQuestionDraft}
                    onChange={(event) => setActiveQuestionDraft(event.target.value)}
                    placeholder="What is this project trying to answer right now?"
                    disabled={busy}
                  />
                  <button type="button" className="btn-secondary" onClick={saveActiveQuestion} disabled={busy}>
                    Save Active Question
                  </button>
                </div>
                <div className="project-context-card">
                  <span className="field-label">Project memory</span>
                  <strong>{projectMemory.length} accepted item{projectMemory.length === 1 ? "" : "s"}</strong>
                  <small>{memoryProposals.filter((item) => item.status === "pending").length} pending proposal{memoryProposals.filter((item) => item.status === "pending").length === 1 ? "" : "s"}</small>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={proposeMemory}
                    disabled={busy || !activeProjectConversationId || projectMessages.length === 0}
                  >
                    Review Memory Ideas
                  </button>
                </div>
              </div>

              {memoryProposals.filter((item) => item.status === "pending").length > 0 && (
                <div className="project-context-card">
                  <span className="field-label">Pending memory proposals</span>
                  {memoryProposals.filter((item) => item.status === "pending").slice(0, 3).map((proposal) => (
                    <div className="project-memory-proposal" key={proposal.proposal_id}>
                      <small>{proposal.generation_method === "llm_refined" ? "LLM-refined" : "Heuristic"} proposal</small>
                      {proposal.items.length === 0 ? (
                        <p>No useful memory items were found in this conversation.</p>
                      ) : (
                        proposal.items.map((item, index) => (
                          <p key={`${proposal.proposal_id}-${index}`}>
                            <strong>{item.type.replace(/_/g, " ")}</strong>: {item.content}
                          </p>
                        ))
                      )}
                      <div className="project-chat-actions">
                        <button type="button" className="btn-secondary" onClick={() => void acceptMemory(proposal)} disabled={busy || proposal.items.length === 0}>
                          Accept
                        </button>
                        <button type="button" className="btn-ghost" onClick={() => void rejectMemory(proposal)} disabled={busy}>
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="project-chat-card">
                <div className="project-chat-head">
                  <div>
                    <span className="field-label">Project Map</span>
                    <strong>Preview before writing to Obsidian</strong>
                    <small>Uses accepted memory, source intake, source roles, and the active question.</small>
                  </div>
                  <div className="project-chat-actions">
                    <button type="button" className="btn-secondary" onClick={buildMapPreview} disabled={busy}>
                      Generate Preview
                    </button>
                    <button type="button" className="btn-primary" onClick={saveProjectMap} disabled={busy || !mapPreview.trim()}>
                      Apply Map
                    </button>
                  </div>
                </div>
                {mapPreview && (
                  <textarea
                    className="field project-preview-textarea"
                    value={mapPreview}
                    onChange={(event) => setMapPreview(event.target.value)}
                    disabled={busy}
                  />
                )}
              </div>

              <div className="project-chat-card">
                <div className="project-chat-head">
                  <div>
                    <span className="field-label">Project Tools</span>
                    <strong>Light research helpers</strong>
                    <small>Context pack: {contextPackState}. Tools produce previews unless you apply a synthesis.</small>
                  </div>
                  <div className="project-chat-actions">
                    <button type="button" className="btn-secondary" onClick={rebuildContextPackNow} disabled={busy}>
                      Rebuild Context Pack
                    </button>
                    <button type="button" className="btn-secondary" onClick={runSummarizeProject} disabled={busy}>
                      Summarize State
                    </button>
                  </div>
                </div>
                <label className="settings-field">
                  <span className="field-label">Tool lens</span>
                  <input
                    className="field"
                    value={toolQuestion}
                    onChange={(event) => setToolQuestion(event.target.value)}
                    placeholder="Optional question or comparison lens"
                    disabled={busy}
                  />
                </label>
                <div className="project-chat-controls">
                  <label className="settings-field compact">
                    <span className="field-label">Trace term</span>
                    <input
                      className="field"
                      value={traceTerm}
                      onChange={(event) => setTraceTerm(event.target.value)}
                      placeholder="Key term or phrase"
                      disabled={busy}
                    />
                  </label>
                  <button type="button" className="btn-secondary" onClick={runTraceTerm} disabled={busy || !traceTerm.trim()}>
                    Trace
                  </button>
                  <button type="button" className="btn-secondary" onClick={runRelevantSources} disabled={busy}>
                    Relevant Sources
                  </button>
                  <button type="button" className="btn-secondary" onClick={runCompareSources} disabled={busy}>
                    Compare Sources
                  </button>
                  <button type="button" className="btn-secondary" onClick={runFindTensions} disabled={busy}>
                    Find Tensions
                  </button>
                </div>
                <div className="project-chat-controls">
                  <label className="settings-field compact">
                    <span className="field-label">Synthesis goal</span>
                    <input
                      className="field"
                      value={synthesisGoal}
                      onChange={(event) => setSynthesisGoal(event.target.value)}
                      placeholder="What should the synthesis explain?"
                      disabled={busy}
                    />
                  </label>
                  <button type="button" className="btn-secondary" onClick={makeSynthesisPreview} disabled={busy}>
                    Create Synthesis Preview
                  </button>
                  <button type="button" className="btn-primary" onClick={saveSynthesis} disabled={busy || !synthesisPreview}>
                    Apply Synthesis
                  </button>
                </div>
                {(toolResearch || synthesisPreview) && (
                  <ResearchActionResultCard
                    research={toolResearch ?? undefined}
                    synthesisPreview={synthesisPreview ?? undefined}
                    onOpenSource={focusSource}
                    onUseInSynthesis={(sourceId) => {
                      const source = project.source_summaries.find((item) => item.document_id === sourceId);
                      if (source) prepareSynthesisForSource(source);
                      else setActiveSourceId(sourceId);
                    }}
                  />
                )}
                {toolOutput && (
                  <textarea
                    className="field project-preview-textarea"
                    value={toolOutput}
                    onChange={(event) => setToolOutput(event.target.value)}
                    disabled={busy}
                  />
                )}
              </div>

              <div className="project-chat-card">
                <div className="project-chat-head">
                  <div>
                    <span className="field-label">Project Chat</span>
                    <strong>Ask Zayn inside this project</strong>
                    <small>Uses project instructions, working memory, sources, and relevant local knowledge.</small>
                  </div>
                  <div className="project-chat-actions">
                    <button type="button" className="btn-secondary" onClick={newProjectChat} disabled={chatBusy}>
                      New Chat
                    </button>
                    <button type="button" className="btn-ghost" onClick={removeProjectChat} disabled={chatBusy || !activeProjectConversationId}>
                      Delete
                    </button>
                  </div>
                </div>

                <div className="project-chat-controls">
                  <label className="settings-field compact">
                    <span className="field-label">Conversation</span>
                    <select
                      className="field"
                      value={activeProjectConversationId ?? ""}
                      onChange={(event) => void selectProjectConversation(event.target.value)}
                      disabled={chatBusy}
                    >
                      {projectConversations.length === 0 ? (
                        <option value="">No project chats yet</option>
                      ) : (
                        projectConversations.map((conversation) => (
                          <option key={conversation.id} value={conversation.id}>
                            {conversation.title}
                          </option>
                        ))
                      )}
                    </select>
                  </label>
                  <label className="settings-field compact">
                    <span className="field-label">Source scope</span>
                    <select
                      className="field"
                      value={activeSourceId}
                      onChange={(event) => setActiveSourceId(event.target.value)}
                      disabled={chatBusy}
                    >
                      <option value="all">All project sources</option>
                      {project.source_summaries.map((source) => (
                        <option key={source.document_id} value={source.document_id}>
                          {source.title}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="project-chat-timeline" aria-live="polite">
                  {projectMessages.length === 0 ? (
                    <div className="project-chat-empty">
                      <strong>Start with the project itself.</strong>
                      <span>Try “What is this project about so far?” or “What sources are in this project?”</span>
                    </div>
                  ) : (
                    projectMessages.map((message) => (
                      <article key={message.id} className={`project-chat-message ${message.role}`}>
                        <div className="project-chat-role">{message.role === "assistant" ? "Zayn" : "You"}</div>
                        <p>{message.content}</p>
                        {message.role === "assistant" && contextTraceLine(message) && (
                          <small>{contextTraceLine(message)}</small>
                        )}
                        {message.role === "assistant" && (
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => setWeaveMessage(message)}
                            disabled={!activeProjectConversationId}
                          >
                            Weave
                          </button>
                        )}
                      </article>
                    ))
                  )}
                </div>

                <form className="project-chat-composer" onSubmit={submitProjectQuestion}>
                  <textarea
                    className="field"
                    value={projectQuestion}
                    onChange={(event) => setProjectQuestion(event.target.value)}
                    placeholder="Ask Zayn about this project..."
                    disabled={chatBusy}
                  />
                  <button type="submit" className="btn-primary" disabled={chatBusy || !projectQuestion.trim()}>
                    {chatBusy ? "Thinking…" : "Send"}
                  </button>
                </form>
              </div>

              <div className="modal-foot project-foot-inline">
                <button type="button" className="btn-secondary" onClick={() => setStep("sources")} disabled={busy}>
                  Add Source
                </button>
                <button type="button" className="btn-secondary" onClick={handleFinalize} disabled={busy}>
                  {busy ? "Updating…" : "Finalize Workspace"}
                </button>
                <button type="button" className="btn-ghost" onClick={handleArchive} disabled={busy}>
                  Archive Project
                </button>
                <button type="button" className="btn-primary" onClick={onClose} disabled={busy}>
                  Done
                </button>
              </div>
            </div>
          )}

          {step === "view" && warning && <p className="settings-hint">{warning}</p>}
          {error && <p className="settings-error">{error}</p>}
        </div>
      </section>
  );

  return isWorkspace ? (
    <>
      {wizardContent}
      {project && weaveMessage && (
        <div onMouseDown={(event) => event.stopPropagation()}>
          <KnowledgeWeaveModal
            documentId={activeSourceId === "all" ? "" : activeSourceId}
            conversationId={activeProjectConversationId}
            message={weaveMessage}
            selectedContext={null}
            projectId={project.project_id}
            activeDocumentId={activeSourceId === "all" ? null : activeSourceId}
            onClose={() => setWeaveMessage(null)}
          />
        </div>
      )}
    </>
  ) : (
    <div className="modal-scrim" role="presentation" onMouseDown={onClose}>
      {wizardContent}
      {project && weaveMessage && (
        <div onMouseDown={(event) => event.stopPropagation()}>
          <KnowledgeWeaveModal
            documentId={activeSourceId === "all" ? "" : activeSourceId}
            conversationId={activeProjectConversationId}
            message={weaveMessage}
            selectedContext={null}
            projectId={project.project_id}
            activeDocumentId={activeSourceId === "all" ? null : activeSourceId}
            onClose={() => setWeaveMessage(null)}
          />
        </div>
      )}
    </div>
  );
}
