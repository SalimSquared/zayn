import type { ActionPlan, ActionPlanStep } from "./actionPlanTypes";
import type { ContextSnapshot, ZaynCommandActionId } from "./actionTypes";
import { getActionById } from "./actionRegistry";

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createStep(id: ZaynCommandActionId, payload: Record<string, any> = {}): ActionPlanStep {
  const definition = getActionById(id);
  return {
    id: makeId("step"),
    actionId: id,
    label: definition?.title || id,
    description: definition?.description || "",
    status: "pending",
    safetyClass: definition?.safetyClass || "read_only",
    payload,
  };
}

export function planActionSequence(command: string, context: ContextSnapshot): ActionPlan | null {
  const clean = command.toLowerCase().trim();
  
  // 1. Summarize this and make a note
  if (/\bsummarize\b/.test(clean) && /\bnote\b/.test(clean)) {
    return {
      id: makeId("plan"),
      title: "Summarize and note",
      originalRequest: command,
      status: "awaiting_review",
      steps: [
        createStep("document.summarize_current"),
        createStep("notes.create_preview", { autoNote: true }),
      ],
      currentStepIndex: 0,
      contextSnapshot: context,
      safetySummary: "This plan involves a read-only summary followed by a note preview. No data is written to your vault silently.",
      speechSummary: "I can summarize this document and then prepare a note preview for you.",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  // 2. Read this then quiz me
  if (/\bread\b/.test(clean) && /\bquiz\b/.test(clean)) {
    return {
      id: makeId("plan"),
      title: "Read and quiz",
      originalRequest: command,
      status: "awaiting_review",
      steps: [
        createStep("tts.speak_selected", { previewOnly: true }),
        createStep("study.quiz_me"),
      ],
      currentStepIndex: 0,
      contextSnapshot: context,
      safetySummary: "This plan will generate audio for the selected text and then start a study quiz.",
      speechSummary: "I'll read this aloud for you, and once finished, we can start a short quiz.",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  // 3. Explain this and save it
  if (/\bexplain\b/.test(clean) && /\bsave\b/.test(clean)) {
    return {
      id: makeId("plan"),
      title: "Explain and save",
      originalRequest: command,
      status: "awaiting_review",
      steps: [
        createStep("document.explain_selection"),
        createStep("obsidian.create_note_preview"),
      ],
      currentStepIndex: 0,
      contextSnapshot: context,
      safetySummary: "This plan will explain the selected text and then prepare an Obsidian note preview.",
      speechSummary: "I'll explain this part and then draft an Obsidian note with the explanation.",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  // 4. Turn that into a task and add to Obsidian
  if (/\btask\b/.test(clean) && /\bobsidian\b/.test(clean)) {
    return {
      id: makeId("plan"),
      title: "Task and Obsidian note",
      originalRequest: command,
      status: "awaiting_review",
      steps: [
        createStep("task.create_proposal"),
        createStep("obsidian.create_note_preview"),
      ],
      currentStepIndex: 0,
      contextSnapshot: context,
      safetySummary: "This plan creates a local task draft and an Obsidian note preview.",
      speechSummary: "I can draft a local task and then prepare an Obsidian note preview for you.",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  // 6. Compare these sources and make a synthesis note
  if (/\bcompare\b/.test(clean) && /\bsynthesis\b/.test(clean)) {
    return {
      id: makeId("plan"),
      title: "Compare and synthesize",
      originalRequest: command,
      status: "awaiting_review",
      steps: [
        createStep("project.compare_sources"),
        createStep("project.create_synthesis_preview"),
        createStep("project.save_synthesis_preview"),
      ],
      currentStepIndex: 0,
      contextSnapshot: context,
      safetySummary: "This plan compares sources, generates a synthesis, and then prepares an Obsidian preview. Each step is read-only or preview-only.",
      speechSummary: "I'll compare the sources, create a synthesis preview, and then prepare an Obsidian note for you.",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  // 7. Find tensions and draft follow-up tasks
  if (/\b(find tensions|source tensions)\b/.test(clean) && /\btask\b/.test(clean)) {
    return {
      id: makeId("plan"),
      title: "Find tensions and task",
      originalRequest: command,
      status: "awaiting_review",
      steps: [
        createStep("project.find_tensions"),
        createStep("task.create_proposal", { kind: "follow_up" }),
      ],
      currentStepIndex: 0,
      contextSnapshot: context,
      safetySummary: "This plan identifies tensions between sources and then proposes follow-up tasks. No tasks are created until you confirm.",
      speechSummary: "I'll find any tensions between sources and then suggest some follow-up tasks for you.",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  // 8. Trace this term and save the result
  if (/\btrace\b/.test(clean) && /\bsave\b/.test(clean)) {
    return {
      id: makeId("plan"),
      title: "Trace and save",
      originalRequest: command,
      status: "awaiting_review",
      steps: [
        createStep("project.trace_term"),
        createStep("notes.create_preview"),
      ],
      currentStepIndex: 0,
      contextSnapshot: context,
      safetySummary: "This plan traces a term through project sources and prepares a note preview of the results.",
      speechSummary: "I'll trace that term and then prepare a note preview with the findings.",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  // 9. Answer active question and save to Obsidian
  if (/\banswer\b/.test(clean) && /\bsave\b/.test(clean)) {
     return {
       id: makeId("plan"),
       title: "Answer and save",
       originalRequest: command,
       status: "awaiting_review",
       steps: [
         createStep("project.answer_active_question"),
         createStep("obsidian.create_note_preview"),
       ],
       currentStepIndex: 0,
       contextSnapshot: context,
       safetySummary: "This plan answers the active project question and drafts an Obsidian note preview.",
       speechSummary: "I'll analyze the sources to answer your question and then draft a note for you.",
       createdAt: new Date().toISOString(),
       updatedAt: new Date().toISOString(),
     };
  }

  // 10. Summarize source and make a note
  if (/\bsummarize\b/.test(clean) && /\bsource\b/.test(clean) && /\bnote\b/.test(clean)) {
    return {
      id: makeId("plan"),
      title: "Summarize source and note",
      originalRequest: command,
      status: "awaiting_review",
      steps: [
        createStep("project.summarize_active_source"),
        createStep("notes.create_preview"),
      ],
      currentStepIndex: 0,
      contextSnapshot: context,
      safetySummary: "This plan summarizes the active source and prepares a note preview.",
      speechSummary: "I'll summarize the active source and then prepare a note preview for you.",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  return null;
}
