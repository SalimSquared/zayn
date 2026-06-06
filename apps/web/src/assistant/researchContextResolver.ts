import type { ContextSnapshot } from "./actionTypes";

export type ResearchIntent =
  | "project_summary"
  | "project_summarize_active_source"
  | "project_answer_active_question"
  | "project_show_active_question"
  | "project_show_evidence"
  | "project_save_synthesis_preview"
  | "project_save_to_working_memory_preview"
  | "project_create_memory_proposal"
  | "trace_term"
  | "find_relevant_sources"
  | "compare_sources"
  | "find_tensions"
  | "synthesis_preview"
  | "document_question"
  | "save_last_result"
  | "read_relevant_passage"
  | "pause_reading"
  | "resume_reading"
  | "repeat"
  | "quiz_me"
  | "give_hint"
  | "next_question"
  | "stop_quiz"
  | "explain_more"
  | "continue"
  | "retry"
  | "recall_first_point"
  | "research_help"
  | "external_future"
  | "unknown";

export interface ResearchIntentResolution {
  intent: ResearchIntent;
  term: string | null;
  question: string | null;
  hasProjectContext: boolean;
  hasDocumentContext: boolean;
  hasSelectedPassage: boolean;
  missingContext: string | null;
  progressLabels: string[];
}

function cleanCommand(command: string): string {
  return command.trim().toLowerCase().replace(/\s+/g, " ");
}

function stripResearchPrefix(value: string): string {
  return value
    .replace(/^(hey zayn|zayn|please|can you|could you)\s+/i, "")
    .replace(/\b(in this project|in my project|for this project|from this project)\b/gi, "")
    .trim();
}

export function extractTraceTermFromResearchCommand(command: string): string {
  const clean = stripResearchPrefix(command);
  const term =
    clean.match(/\btrace (?:the term |term )?(.+?)(?: in | across | through |$)/i)?.[1] ??
    clean.match(/\bwhere does (?:the idea|this idea|(.+?)) show up\b/i)?.[1] ??
    clean.match(/\bfind (.+?) in (?:this )?project\b/i)?.[1] ??
    "";
  return term.replace(/[?.!,]+$/g, "").trim();
}

export function extractResearchQuestion(command: string): string {
  return stripResearchPrefix(command).replace(/[?.!]+$/g, "").trim();
}

export function resolveResearchIntent(
  command: string,
  context: ContextSnapshot,
): ResearchIntentResolution {
  const clean = cleanCommand(command);
  let intent: ResearchIntent = "unknown";

  if (/\b(what research voice commands|research commands|voice research help)\b/.test(clean)) {
    intent = "research_help";
  } else if (/\b(quiz me|test my understanding|ask me a question|test me)\b/.test(clean)) {
    intent = "quiz_me";
  } else if (/\b(give me a hint|hint|help me with this question)\b/.test(clean)) {
    intent = "give_hint";
  } else if (/\b(next question|skip question|another question)\b/.test(clean)) {
    intent = "next_question";
  } else if (/\b(stop quiz|end quiz|stop study mode|end study mode)\b/.test(clean)) {
    intent = "stop_quiz";
  } else if (/\b(explain more|more details|elaborate|tell me more|what do you mean)\b/.test(clean)) {
    intent = "explain_more";
  } else if (/\b(what was the first thing you said|go back to the first point)\b/.test(clean)) {
    intent = "recall_first_point";
  } else if (/\b(continue|keep going|next)\b/.test(clean)) {
    intent = "continue";
  } else if (/\b(try again|retry|redo)\b/.test(clean)) {
    intent = "retry";
  } else if (/\b(search the whole internet|search the internet|search the web|external sources|web sources)\b/.test(clean)) {
    intent = "external_future";
  } else if (/\b(save that|save this|make that a note|turn that into a note|knowledge weaving preview|knowledge weave this|send (that|this) to obsidian)\b/.test(clean)) {
    intent = "save_last_result";
  } else if (/\b(create synthesis preview|synthesis preview|make a synthesis|draft a synthesis|synthesis note|project note)\b/.test(clean)) {
    intent = "synthesis_preview";
  } else if (/\b(find tensions|source tensions|disagree|disagreements|contradictions|unresolved questions)\b/.test(clean)) {
    intent = "find_tensions";
  } else if (/\b(compare (these |my |the )?sources|compare .+ sources|compare what my sources say|compare that|compare this)\b/.test(clean)) {
    intent = "compare_sources";
  } else if (/\b(find useful sources|find relevant sources|sources about|find sources)\b/.test(clean)) {
    intent = "find_relevant_sources";
  } else if (/\b(trace|where does .+ show up|find .+ in (this )?project)\b/.test(clean)) {
    intent = "trace_term";
  } else if (/\b(summarize (this |my |the )?project|state of (this |my |the ).*project|what have i found so far|project state|use this project|what about the project)\b/.test(clean)) {
    intent = "project_summary";
  } else if (/\b(summarize (the |this )?active source|what does (the |this )?active source say|summarize (the |this )?source)\b/.test(clean)) {
    intent = "project_summarize_active_source";
  } else if (/\b(answer (the |this |my )?active question|answer (the |this |my )?question|research answer)\b/.test(clean)) {
    intent = "project_answer_active_question";
  } else if (/\b(what is (the |this |my )?active question|what are we trying to answer|show (the |this |my )?active question)\b/.test(clean)) {
    intent = "project_show_active_question";
  } else if (/\b(show (the |this |my )?evidence|cite (the |this |my )?source|what source supports that|show evidence)\b/.test(clean)) {
    intent = "project_show_evidence";
  } else if (/\b(save (this |that )?synthesis|turn (this |that )?into (a )?project note|save synthesis to obsidian)\b/.test(clean)) {
    intent = "project_save_synthesis_preview";
  } else if (/\b(save (that |this )?to working memory|remember (that |this )?in (the )?project)\b/.test(clean)) {
    intent = "project_save_to_working_memory_preview";
  } else if (/\b(propose (project )?memory|extract (project )?memory|add to (project )?memory)\b/.test(clean)) {
    intent = "project_create_memory_proposal";
  } else if (/\b(what does this document say|what does the document say|summarize this section|explain this passage|explain the passage|what about the document)\b/.test(clean)) {
    intent = "document_question";
  } else if (/\b(read the relevant|read the most relevant|read this passage|read it aloud|read this)\b/.test(clean)) {
    intent = "read_relevant_passage";
  } else if (/\b(pause|stop reading|pause reading|hold on)\b/.test(clean)) {
    intent = "pause_reading";
  } else if (/\b(resume|resume reading|start reading again)\b/.test(clean)) {
    intent = "resume_reading";
  } else if (/\b(repeat (that|this)|read (that|this) again|go back)\b/.test(clean)) {
    intent = "repeat";
  }

  const needsProject = [
    "project_summary",
    "project_summarize_active_source",
    "project_answer_active_question",
    "project_show_active_question",
    "project_show_evidence",
    "project_save_synthesis_preview",
    "project_save_to_working_memory_preview",
    "project_create_memory_proposal",
    "trace_term",
    "compare_sources",
    "find_tensions",
    "find_relevant_sources",
    "synthesis_preview",
  ].includes(intent);
  const needsDocument = ["document_question", "read_relevant_passage", "quiz_me", "project_summarize_active_source"].includes(intent);
  const missingContext = needsProject && !context.hasActiveProject
    ? "Open or select a project first."
    : needsDocument && !context.hasActiveDocument && !context.hasUsableSelection
      ? "Open a Reader document or select a passage first."
      : null;

  const progressLabels =
    intent === "quiz_me"
      ? ["Analyzing context...", "Generating questions...", "Quiz ready"]
      : intent === "project_answer_active_question"
        ? ["Analyzing sources...", "Answering question...", "Result ready"]
      : intent === "project_show_evidence"
        ? ["Finding evidence...", "Extracting snippets...", "Evidence found"]
      : intent === "compare_sources"
        ? ["Finding project...", "Reading sources...", "Comparing sources...", "Preparing preview..."]
      : intent === "find_tensions"
        ? ["Finding project...", "Reading sources...", "Finding tensions...", "Preparing preview..."]
      : intent === "find_relevant_sources"
        ? ["Finding project...", "Searching local sources...", "Preparing source list..."]
      : intent === "synthesis_preview" || intent === "project_save_synthesis_preview"
        ? ["Finding project...", "Reading sources...", "Preparing synthesis...", "Preview ready"]
      : intent === "trace_term"
        ? ["Finding project...", "Searching local sources...", "Preparing trace..."]
      : intent === "project_summary"
        ? ["Finding project...", "Reading project context...", "Preparing summary..."]
      : ["Resolving context...", "Preparing response..."];

  return {
    intent,
    term: intent === "trace_term" ? extractTraceTermFromResearchCommand(command) : null,
    question: extractResearchQuestion(command),
    hasProjectContext: context.hasActiveProject,
    hasDocumentContext: context.hasActiveDocument,
    hasSelectedPassage: context.hasUsableSelection,
    missingContext,
    progressLabels,
  };
}
