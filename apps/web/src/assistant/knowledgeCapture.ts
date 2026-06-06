import type {
  ContextSnapshot,
  ZaynCommandAction,
} from "./actionTypes";
import type {
  KnowledgeCaptureSource,
  KnowledgeCaptureSourceType,
  KnowledgeWeaveDestinationHint,
  KnowledgeWeaveNoteType,
  KnowledgeWeaveRequest,
  ObsidianNoteDestination,
  ObsidianNoteDestinationId,
  ReaderSelection,
} from "../types";

const DESTINATION_COPY: Record<ObsidianNoteDestinationId, {
  label: string;
  description: string;
  hint: KnowledgeWeaveDestinationHint;
}> = {
  source_note: {
    label: "Source Note",
    description: "Attach this idea to the current document or source.",
    hint: "document_notes",
  },
  project_note: {
    label: "Project Note",
    description: "Save this inside the active research project.",
    hint: "project_source_note",
  },
  project_question_note: {
    label: "Project Question Note",
    description: "Connect this to the project's active question.",
    hint: "project_question",
  },
  project_synthesis: {
    label: "Project Synthesis / Output",
    description: "Save this as a durable project output or synthesis.",
    hint: "project_synthesis",
  },
  universal_knowledge: {
    label: "Universal Knowledge Note",
    description: "Save this as a reusable idea outside one project.",
    hint: "universal_knowledge",
  },
  daily_plan_note: {
    label: "Daily Plan Note",
    description: "Save this day plan as a note. It does not sync Calendar or Reminders.",
    hint: "knowledge_questions",
  },
  task_followup_note: {
    label: "Task Follow-up Note",
    description: "Save this follow-up as a note without changing local tasks.",
    hint: "knowledge_questions",
  },
  working_memory: {
    label: "Working Memory",
    description: "Append this to your vault's active Working Memory section.",
    hint: "working_memory",
  },
};

function nowIso(): string {
  return new Date().toISOString();
}

function compactText(value: string, max = 900): string {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function sourceTypeLabel(type: KnowledgeCaptureSourceType): string {
  return type.replace(/_/g, " ");
}

function makeSourceId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function selectedContextFromSource(source: KnowledgeCaptureSource): ReaderSelection | null {
  if (source.sourceType !== "reader_selection" || !source.sourceDocumentId) return null;
  return {
    type: "reader_selection",
    text: source.body,
    document_id: source.sourceDocumentId,
    segment_ids: [],
    page_start: null,
    page_end: null,
    block_ids: [],
    char_count: source.body.length,
    source_label: source.sourceDocumentTitle ?? "Selected passage",
  };
}

export function createCaptureSourceFromAction(action: ZaynCommandAction): KnowledgeCaptureSource | null {
  const snapshot = action.contextSnapshot;
  const command = String(action.payload?.question ?? action.payload?.term ?? action.label ?? "");
  if (action.resultMarkdown?.trim()) {
    const sourceType: KnowledgeCaptureSourceType =
      action.id === "document.explain_selection"
        ? "document_explanation"
        : action.id === "document.summarize_current"
          ? "document_summary"
          : action.id === "project.summarize_state"
            ? "project_summary"
            : action.id === "project.trace_term"
              ? "trace_term_result"
              : action.id === "day.plan"
                ? "day_plan"
                : action.sourceSurface === "companion"
                  ? "companion_result"
                  : "home_result";
    return {
      sourceId: makeSourceId(action.id),
      sourceType,
      title: action.resultSummary || action.label,
      body: action.resultMarkdown,
      excerpt: snapshot.selectedPassageText ? compactText(snapshot.selectedPassageText, 360) : null,
      sourceDocumentId: snapshot.activeDocumentId,
      sourceDocumentTitle: snapshot.activeDocumentTitle,
      sourceProjectId: snapshot.activeProjectId,
      sourceProjectTitle: snapshot.activeProjectTitle,
      activeQuestion: snapshot.activeQuestion,
      traceTerm: action.id === "project.trace_term" && typeof action.payload.term === "string" ? action.payload.term : null,
      createdAt: nowIso(),
      modelRole: action.modelRole,
      originatingSurface: action.sourceSurface,
      actionResultId: `${action.id}:${action.label}`,
    };
  }

  if (snapshot.selectedPassageText?.trim()) {
    return createCaptureSourceFromContext(snapshot, command || "Selected passage");
  }

  return null;
}

export function createCaptureSourceFromContext(
  snapshot: ContextSnapshot,
  requestedTitle = "Note preview",
): KnowledgeCaptureSource | null {
  const selected = snapshot.selectedPassageText?.trim();
  if (selected) {
    return {
      sourceId: makeSourceId("reader_selection"),
      sourceType: "reader_selection",
      title: snapshot.activeDocumentTitle ? `${snapshot.activeDocumentTitle} — selected passage` : requestedTitle,
      body: selected,
      excerpt: compactText(selected, 360),
      sourceDocumentId: snapshot.activeDocumentId,
      sourceDocumentTitle: snapshot.activeDocumentTitle,
      sourceProjectId: snapshot.activeProjectId,
      sourceProjectTitle: snapshot.activeProjectTitle,
      activeQuestion: snapshot.activeQuestion,
      createdAt: nowIso(),
      originatingSurface: snapshot.activeSurface,
    };
  }

  if (snapshot.activeSegmentText?.trim()) {
    return {
      sourceId: makeSourceId("active_segment"),
      sourceType: "reader_selection",
      title: snapshot.activeDocumentTitle ? `${snapshot.activeDocumentTitle} — current segment` : requestedTitle,
      body: snapshot.activeSegmentText.trim(),
      excerpt: compactText(snapshot.activeSegmentText, 360),
      sourceDocumentId: snapshot.activeDocumentId,
      sourceDocumentTitle: snapshot.activeDocumentTitle,
      sourceProjectId: snapshot.activeProjectId,
      sourceProjectTitle: snapshot.activeProjectTitle,
      activeQuestion: snapshot.activeQuestion,
      createdAt: nowIso(),
      originatingSurface: snapshot.activeSurface,
    };
  }

  return null;
}

export function createCaptureSourceFromUserText(text: string, snapshot: ContextSnapshot): KnowledgeCaptureSource | null {
  const body = text.trim();
  if (!body) return null;
  return {
    sourceId: makeSourceId("user_text"),
    sourceType: "user_text",
    title: "User note draft",
    body,
    excerpt: compactText(body, 360),
    sourceDocumentId: snapshot.activeDocumentId,
    sourceDocumentTitle: snapshot.activeDocumentTitle,
    sourceProjectId: snapshot.activeProjectId,
    sourceProjectTitle: snapshot.activeProjectTitle,
    activeQuestion: snapshot.activeQuestion,
    createdAt: nowIso(),
    originatingSurface: snapshot.activeSurface,
  };
}

export function destinationsForCapture(source: KnowledgeCaptureSource | null): ObsidianNoteDestination[] {
  const hasDocument = Boolean(source?.sourceDocumentId);
  const hasProject = Boolean(source?.sourceProjectId);
  const hasQuestion = Boolean(source?.activeQuestion && source.sourceProjectId);
  const isProjectOutput = source?.sourceType === "project_summary" ||
    source?.sourceType === "trace_term_result" ||
    source?.sourceType === "project_synthesis";
  const isDayPlan = source?.sourceType === "day_plan" || source?.sourceType === "morning_briefing";
  const isTask = source?.sourceType === "task_note";

  function destination(id: ObsidianNoteDestinationId, available: boolean, unavailableReason: string | null = null): ObsidianNoteDestination {
    const copy = DESTINATION_COPY[id];
    return {
      id,
      label: copy.label,
      description: copy.description,
      weaveDestinationHint: copy.hint,
      available,
      unavailableReason,
    };
  }

  return [
    destination("source_note", hasDocument, "Needs a current document or source."),
    destination("project_note", hasProject, "Needs an active project."),
    destination("project_question_note", hasQuestion, "Needs an active project question."),
    destination("project_synthesis", Boolean(hasProject && isProjectOutput), "Needs a project summary, trace, or synthesis result."),
    destination("universal_knowledge", Boolean(source?.body.trim()), "Needs real content to capture."),
    destination("daily_plan_note", Boolean(isDayPlan), "Needs a generated day plan or morning briefing."),
    destination("task_followup_note", Boolean(isTask), "Needs a task or follow-up source."),
    destination("working_memory", Boolean(source?.body.trim()), "Needs real content to capture."),
  ];
}

export function defaultDestinationForCapture(source: KnowledgeCaptureSource | null): ObsidianNoteDestinationId {
  if (!source) return "universal_knowledge";
  if (source.preferredDestinationId) return source.preferredDestinationId;
  if (source.sourceType === "day_plan" || source.sourceType === "morning_briefing") return "daily_plan_note";
  if (source.sourceType === "project_summary" || source.sourceType === "project_synthesis") return "project_synthesis";
  if (source.sourceType === "trace_term_result") return source.sourceProjectId ? "project_note" : "universal_knowledge";
  if (source.sourceDocumentId) return "source_note";
  if (source.sourceProjectId) return "project_note";
  return "universal_knowledge";
}

export function noteTypeForCapture(source: KnowledgeCaptureSource | null): KnowledgeWeaveNoteType {
  if (!source) return "auto";
  if (source.sourceType === "reader_selection") return "highlight_note";
  if (source.sourceType === "trace_term_result") return "term_note";
  if (source.sourceType === "project_summary" || source.sourceType === "document_summary") return "conversation_distillation";
  if (source.sourceType === "day_plan" || source.sourceType === "morning_briefing") return "question_note";
  return "auto";
}

export function buildKnowledgeWeaveRequest(
  source: KnowledgeCaptureSource,
  destinationId: ObsidianNoteDestinationId,
): KnowledgeWeaveRequest {
  const destination = destinationsForCapture(source).find((item) => item.id === destinationId);
  const contextLines = [
    `Capture source: ${sourceTypeLabel(source.sourceType)}`,
    source.sourceDocumentTitle ? `Document: ${source.sourceDocumentTitle}` : "",
    source.sourceProjectTitle ? `Project: ${source.sourceProjectTitle}` : "",
    source.activeQuestion ? `Active question: ${source.activeQuestion}` : "",
    source.traceTerm ? `Trace term: ${source.traceTerm}` : "",
    source.excerpt ? `Excerpt: ${source.excerpt}` : "",
  ].filter(Boolean);
  return {
    project_id: source.sourceProjectId ?? null,
    active_document_id: source.sourceDocumentId ?? null,
    document_id: source.sourceDocumentId ?? null,
    conversation_id: null,
    message_id: null,
    selected_context: selectedContextFromSource(source),
    user_note: `${contextLines.join("\n")}\n\n${source.body}`.trim(),
    note_type_hint: noteTypeForCapture(source),
    destination_hint: destination?.weaveDestinationHint ?? "auto",
    include_vault_candidates: true,
    allow_new_link_suggestions: true,
  };
}

export function destinationLabel(destinationId: ObsidianNoteDestinationId): string {
  return DESTINATION_COPY[destinationId].label;
}
