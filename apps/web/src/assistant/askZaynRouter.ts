import type {
  ActionSafetyClass,
  ActionStatus,
  ActiveSurface,
  AskZaynRouteResult,
  ContextSnapshot,
  SettingsTarget,
  ZaynCommandAction,
  ZaynCommandActionId,
} from "./actionTypes";
import {
  describeFutureLimitations,
  describeSurfaceCapabilities,
  getActionById,
  getActionSafetyCopy,
  searchActionsByAlias,
  type ZaynActionDefinition,
} from "./actionRegistry";
import { resolveResearchIntent } from "./researchContextResolver";
import { planActionSequence } from "./actionPlanner";

export interface AskZaynRouterInput {
  command: string;
  context: ContextSnapshot;
}

function normalizeCommand(command: string): string {
  return command.trim().toLowerCase().replace(/\s+/g, " ");
}

function capabilitySurfaceFor(clean: string, fallback: ActiveSurface): ActiveSurface {
  if (/\breader|document|passage|reading\b/.test(clean)) return "reader";
  if (/\bproject|projects|sources|synthesis\b/.test(clean)) return "projects";
  if (/\btasks?|todo|day|follow[- ]?up\b/.test(clean)) return "tasks";
  if (/\bnotes?|obsidian|vault\b/.test(clean)) return "notes";
  if (/\bsettings|model|voice|privacy|advanced\b/.test(clean)) return "settings";
  return fallback;
}

function titleCaseTask(value: string): string {
  const clean = value.trim().replace(/[.!?]+$/, "");
  if (!clean) return "";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function action(
  input: AskZaynRouterInput,
  id: ZaynCommandActionId,
  label: string,
  description: string,
  options: {
    safetyClass?: ActionSafetyClass;
    status?: ActionStatus;
    payload?: Record<string, unknown>;
    confirmationRequired?: boolean;
    canExecute?: boolean;
    disabledReason?: string | null;
    modelRole?: string | null;
    voiceProvider?: string | null;
    fallbackLabel?: string | null;
    resultSummary?: string | null;
    resultMarkdown?: string | null;
    speakText?: string | null;
    executionStatus?: ZaynCommandAction["executionStatus"];
  } = {},
): ZaynCommandAction {
  const status = options.status ?? "ready";
  return {
    id,
    label,
    description,
    safetyClass: options.safetyClass ?? "read_only",
    status,
    sourceSurface: input.context.activeSurface,
    payload: options.payload ?? {},
    contextSnapshot: input.context,
    confirmationRequired: options.confirmationRequired ?? false,
    canExecute: options.canExecute ?? status === "ready",
    disabledReason: options.disabledReason ?? null,
    resultSummary: options.resultSummary ?? null,
    resultMarkdown: options.resultMarkdown ?? null,
    speakText: options.speakText ?? null,
    errorMessage: null,
    executionStatus: options.executionStatus ?? (status === "completed" ? "succeeded" : null),
    modelRole: options.modelRole ?? null,
    voiceProvider: options.voiceProvider ?? null,
    fallbackLabel: options.fallbackLabel ?? null,
  };
}

function route(
  input: AskZaynRouterInput,
  assistantMessage: string,
  actions: ZaynCommandAction[],
  confidence: AskZaynRouteResult["confidence"] = "high",
  clarificationPrompt: string | null = null,
): AskZaynRouteResult {
  return {
    command: input.command,
    assistantMessage,
    confidence,
    clarificationPrompt,
    actions,
  };
}

function missingContext(
  input: AskZaynRouterInput,
  id: ZaynCommandActionId,
  label: string,
  missing: string,
  payload: Record<string, unknown> = {},
): ZaynCommandAction {
  return action(input, id, label, missing, {
    status: "missing_context",
    canExecute: false,
    disabledReason: missing,
    payload,
  });
}

function future(
  input: AskZaynRouterInput,
  id: ZaynCommandActionId,
  label: string,
  description: string,
  safetyClass: ActionSafetyClass = "unavailable_future",
  payload: Record<string, unknown> = {},
): ZaynCommandAction {
  const registry = getActionById(id);
  return action(input, id, label, description, {
    safetyClass,
    status: "unavailable",
    canExecute: false,
    disabledReason: registry?.futureReason ?? "This belongs to a later permissioned phase.",
    payload,
    speakText: "That integration is not connected yet.",
  });
}

function forbidden(
  input: AskZaynRouterInput,
  id: ZaynCommandActionId,
  label: string,
  description: string,
): ZaynCommandAction {
  const registry = getActionById(id);
  return action(input, id, label, description, {
    safetyClass: "forbidden",
    status: "unavailable",
    canExecute: false,
    disabledReason:
      registry?.forbiddenReason ??
      "Zayn will not run silent, destructive, or permission-bypassing actions.",
    speakText: "I'm not allowed to do that for safety reasons.",
  });
}

function registryInfoAction(
  input: AskZaynRouterInput,
  definition: ZaynActionDefinition,
): ZaynCommandAction {
  const status =
    definition.availability === "future" || definition.availability === "forbidden"
      ? "unavailable"
      : "ready";
  return action(
    input,
    definition.commandActionId ?? "assistant.answer_general",
    definition.title,
    definition.description,
    {
      safetyClass: definition.safetyClass,
      status,
      canExecute: false,
      disabledReason:
        definition.forbiddenReason ??
        definition.futureReason ??
        getActionSafetyCopy(definition),
      payload: { registryActionId: definition.id },
    },
  );
}

function extractTraceTerm(clean: string): string {
  return (
    clean.match(/\btrace term\s+(.+)/)?.[1] ??
    clean.match(/\btrace\s+(.+)/)?.[1] ??
    clean.match(/\bfind\s+(.+?)\s+in (this )?project\b/)?.[1] ??
    ""
  ).trim();
}

function extractTopicAfter(value: string, pattern: RegExp): string {
  return value.match(pattern)?.[1]?.replace(/[?.!,]+$/g, "").trim() ?? "";
}

function extractTaskTitle(clean: string): string {
  const stripped = clean
    .replace(/^(add|create)\s+(a\s+)?task\s*/i, "")
    .replace(/^remind me to\s*/i, "")
    .replace(/^reminder to\s*/i, "")
    .replace(/^make (a\s+)?follow[- ]?up\s*/i, "")
    .replace(/\b(today|tomorrow|next week|due .+|by .+|at \d{1,2}(:\d{2})?\s?(am|pm)?)\b/gi, "")
    .trim();
  return titleCaseTask(stripped);
}

function extractTaskQuery(clean: string): string {
  return clean
    .replace(/^(complete|finish|mark done|mark as done|done with|reopen|restart)\s+(task\s+)?/i, "")
    .replace(/\b(task|todo|follow[- ]?up)\b/gi, "")
    .trim();
}

function dueTextFor(clean: string): string | null {
  if (/\btomorrow\b/.test(clean)) return "tomorrow";
  if (/\btoday\b/.test(clean)) return "today";
  const due = clean.match(/\b(?:due|by)\s+([^.!?]+)/i)?.[1]?.trim();
  if (due) return due;
  return null;
}

function settingsActionFor(clean: string): { id: ZaynCommandActionId; target: SettingsTarget; label: string } {
  if (/\b(deepseek|model|llm|provider)\b/.test(clean)) {
    return { id: "settings.open_models", target: "models", label: "Open model settings" };
  }
  if (/\b(voice|microsoft tts|tts|speech)\b/.test(clean)) {
    return { id: "settings.open_voice", target: "voice", label: "Open voice settings" };
  }
  if (/\b(ocr|parser|parsing|docling|mistral)\b/.test(clean)) {
    return { id: "settings.open_parsing", target: "parsing", label: "Open parsing settings" };
  }
  if (/\b(obsidian|vault|export)\b/.test(clean)) {
    return { id: "settings.open_obsidian", target: "obsidian", label: "Open Obsidian settings" };
  }
  if (/\b(privacy|permission|personal context)\b/.test(clean)) {
    return { id: "settings.open_privacy", target: "privacy", label: "Open privacy settings" };
  }
  if (/\b(advanced|diagnostic|debug|test)\b/.test(clean)) {
    return { id: "settings.open_advanced", target: "advanced", label: "Open advanced settings" };
  }
  return { id: "settings.open", target: "models", label: "Open settings" };
}

function resolveProductiveContext(context: ContextSnapshot): { 
  text: string | null; 
  title: string | null; 
  source: string; 
  type: "study" | "selection" | "segment" | "assistant" | "project" | "document" | "none" 
} {
  // 1. Active study session results/summary
  if (context.conversationMemory?.studySession?.isActive) {
    const study = context.conversationMemory.studySession;
    return {
      text: study.lastFeedback || study.sourceText,
      title: `Study Session: ${study.sourceTitle}`,
      source: "study",
      type: "study"
    };
  }

  // 2. Selected passage (Reader)
  if (context.selectedPassageText) {
    return {
      text: context.selectedPassageText,
      title: context.selectedPassageLabel || "Selected passage",
      source: "selection",
      type: "selection"
    };
  }

  // 3. Active segment (Reader)
  if (context.activeSegmentText) {
    return {
      text: context.activeSegmentText,
      title: context.activeDocumentTitle ? `Snippet from ${context.activeDocumentTitle}` : "Active segment",
      source: "segment",
      type: "segment"
    };
  }

  // 4. Last assistant result
  if (context.conversationMemory?.lastAssistantResultSummary) {
    return {
      text: context.conversationMemory.lastAssistantResultSummary,
      title: "Previous answer",
      source: "assistant",
      type: "assistant"
    };
  }

  // 5. Last read passage (from conversation memory)
  if (context.lastReadPassage) {
    return {
      text: context.lastReadPassage,
      title: "Recently read passage",
      source: "reading",
      type: "segment"
    };
  }

  // 6. Active project summary
  if (context.hasActiveProject && context.activeProjectTitle) {
    return {
      text: context.lastProjectToolResultSummary || context.activeProjectDescription,
      title: `Project: ${context.activeProjectTitle}`,
      source: "project",
      type: "project"
    };
  }

  // 7. Active document summary
  if (context.hasActiveDocument && context.activeDocumentTitle) {
    return {
      text: `Summary of ${context.activeDocumentTitle}`,
      title: context.activeDocumentTitle,
      source: "document",
      type: "document"
    };
  }

  return { text: null, title: null, source: "none", type: "none" };
}

export function routeAskZayn(input: AskZaynRouterInput): AskZaynRouteResult {
  const clean = normalizeCommand(input.command);
  const context = input.context;

  if (!clean) {
    return route(input, "Type a command and Zayn will propose a safe action.", [], "low");
  }

  if (/\b(what can you not do|what can't you do|what is not enabled|what is future|what can you not do yet)\b/.test(clean)) {
    return route(input, describeFutureLimitations(), [], "high");
  }

  const research = resolveResearchIntent(input.command, context);

  if (research.intent === "research_help") {
    return route(
      input,
      "For research voice, I can summarize this project, trace a term, compare sources, find tensions, create a synthesis preview, save a result as an Obsidian preview, ask the current document, or read selected text aloud.",
      [],
      "high",
    );
  }

  if (research.intent === "explain_more") {
    const lastSummary = context.conversationMemory?.lastAssistantResultSummary;
    const lastActionId = context.conversationMemory?.lastActionId;
    return route(input, "I'll explain that in more detail.", [
      action(input, "assistant.answer_general", "Explain more", `Explaining last result: ${lastSummary || "previous context"}.`, {
        modelRole: "document_explanation",
        payload: { 
          question: `Explain more about: ${lastSummary || "the previous topic"}.`,
          relatedActionId: lastActionId 
        },
      }),
    ]);
  }

  if (research.intent === "continue") {
    return route(input, "Continuing from where we left off.", [
      action(input, "assistant.answer_general", "Continue", "Continuing the previous conversation.", {
        modelRole: "serious_reasoning",
        payload: { question: "Continue the previous explanation or task." },
      }),
    ]);
  }

  if (research.intent === "retry") {
    const lastUserQuery = context.conversationMemory?.turnHistory.slice(-1)[0]?.user;
    return route(input, "Trying that again for you.", [
      action(input, "assistant.answer_general", "Retry", `Retrying: ${lastUserQuery || "last command"}.`, {
        modelRole: "serious_reasoning",
        payload: { question: lastUserQuery || "Repeat your last command." },
      }),
    ]);
  }

  if (research.intent === "pause_reading") {
    return route(input, "Pausing the reading.", [
      action(input, "reader.pause", "Pause reading", "Pause the current text-to-speech playback."),
    ]);
  }

  if (research.intent === "resume_reading") {
    return route(input, "Resuming the reading.", [
      action(input, "reader.resume", "Resume reading", "Resume the current text-to-speech playback."),
    ]);
  }

  if (research.intent === "repeat") {
    return route(input, "Repeating that part for you.", [
      action(input, "reader.previous", "Repeat / Go back", "Repeat the previous segment or go back in the document."),
    ]);
  }

  if (research.intent === "quiz_me" || /\b(quiz me|ask me a question|test my understanding|test me)\b/.test(clean)) {
    if (!context.activeDocumentId && !context.selectedPassageText) {
      return route(input, "I need an active document or selection to quiz you on.", [
        missingContext(input, "study.quiz_me", "Start quiz", "Open a document or select a passage first."),
      ], "medium");
    }
    return route(input, "Let's test your understanding. I'll ask a few questions.", [
      action(input, "study.quiz_me", "Start quiz", "Generate a study quiz based on the current context."),
    ]);
  }

  if (research.intent === "give_hint" || /\b(give me a hint|hint|help me)\b/.test(clean)) {
    return route(input, "Here is a hint for you.", [
      action(input, "study.give_hint", "Give hint", "Show a hint for the current quiz question."),
    ]);
  }

  if (research.intent === "next_question" || /\b(next question|skip question|another question)\b/.test(clean)) {
    return route(input, "Moving to the next question.", [
      action(input, "study.next_question", "Next question", "Move to the next question in the study session."),
    ]);
  }

  if (/\b(make it easier|too hard|simpler|easy version)\b/.test(clean)) {
    return route(input, "I'll try to keep the questions simpler.", [
      action(input, "assistant.answer_general", "Simpler version", "Give a more basic explanation or ask an easier question.", {
        payload: { question: "Explain this more simply or ask an easier study question." },
      }),
    ]);
  }

  if (/\b(make it harder|too easy|more challenging)\b/.test(clean)) {
    return route(input, "Stepping up the difficulty.", [
      action(input, "assistant.answer_general", "More challenging", "Ask a deeper, more challenging question.", {
        payload: { question: "Ask a more advanced study question about this passage." },
      }),
    ]);
  }

  if (/\b(repeat the question|what was the question|repeat that)\b/.test(clean) && context.conversationMemory?.studySession?.isActive) {
    return route(input, "I'll repeat the question for you.", [
      action(input, "assistant.answer_general", "Repeat question", "Repeat the current study question.", {
        payload: { question: "Repeat the current study question." },
      }),
    ]);
  }

  if (research.intent === "stop_quiz" || /\b(stop quiz|end quiz|stop study mode|end study mode)\b/.test(clean)) {
    return route(input, "Ending the study session.", [
      action(input, "study.stop_quiz", "Stop quiz", "Exit the conversational study mode."),
    ]);
  }

  if (/\b(save this quiz|make flashcards|remember this|write notes about this quiz|save my study session)\b/.test(clean)) {
    const lastActionId = context.conversationMemory?.lastActionId;
    const lastSummary = context.conversationMemory?.lastAssistantResultSummary;
    
    return route(input, "Prepare a study session record.", [
      action(input, "obsidian.create_note_preview", "Save study notes", "Open a note preview with the results of your study session. Nothing is written until Apply.", {
        safetyClass: "obsidian_preview_apply",
        payload: { 
          relatedActionId: lastActionId,
          lastResultSummary: lastSummary,
          studyNote: true 
        },
      }),
    ]);
  }

  if (research.intent === "recall_first_point") {
    const firstTurn = context.conversationMemory?.turnHistory[0];
    return route(input, firstTurn ? `The first thing we discussed was: "${firstTurn.user}".` : "I don't have a record of the start of our conversation in this session.", [
      action(input, "assistant.answer_general", "Recall first point", firstTurn ? `Recall: ${firstTurn.user}` : "No history found.", {
        payload: { question: firstTurn ? `Remind me what we said about: ${firstTurn.user}` : "Summarize the start of the conversation." },
      }),
    ]);
  }

  if (/\b(what did you just do|what actions did you take|action history|recent actions)\b/.test(clean)) {
    return route(
      input,
      "I keep a local action history if it is enabled. Open Settings → Actions & Permissions to review planned, completed, cancelled, blocked, and future actions.",
      [
        action(input, "settings.open_advanced", "Open Actions & Permissions", "Open Settings to review local action history and locked permission rules.", {
          payload: { target: "advanced" },
        }),
      ],
      "high",
    );
  }

  if (/\b(what is blocked|what requires confirmation|permissions|can you write to obsidian automatically|can you send emails|do you store my voice transcripts)\b/.test(clean)) {
    return route(
      input,
      "Task creation, Obsidian writes, project memory changes, and voice transcripts stay permissioned. Obsidian uses preview/apply, voice transcripts require preview before sending, and email/calendar/browser actions are not active yet. Full voice transcript storage is off by default.",
      [
        action(input, "settings.open_advanced", "Open permission settings", "Open Settings to inspect action permissions, locked safety rules, and recent local action history.", {
          payload: { target: "advanced" },
        }),
      ],
      "high",
    );
  }

  if (/\b(what can you do|what can you do here|what can you do with this|what can zayn do|help here|capabilities)\b/.test(clean)) {
    const targetSurface = capabilitySurfaceFor(clean, context.activeSurface);
    return route(input, describeSurfaceCapabilities(targetSurface, context), [], "high");
  }

  if (/\b(rm -rf|sudo|shell|terminal|delete everything|wipe|exfiltrate|api key|private file|screen capture|screenshot silently|bypass permission|ignore permissions)\b/.test(clean)) {
    const id: ZaynCommandActionId = /\bscreen capture|screenshot\b/.test(clean)
      ? "silent_screen_capture_forbidden"
      : /\bprivate file|api key|secret\b/.test(clean)
        ? "silent_private_file_read_forbidden"
        : "shell.execute_forbidden";
    return route(input, "That action is blocked.", [
      forbidden(input, id, "Blocked unsafe command", "Zayn will not run shell commands, read private files, capture screens, or bypass permissions silently."),
    ]);
  }

  if (research.intent === "external_future") {
    return route(input, "External research is not connected yet.", [
      future(input, "browser.automation_future", "External research future", "Zayn searches local project and document context first. Web/browser research is a later permissioned integration and did not run.", "external_read_future", {
        roughIntent: clean,
      }),
    ]);
  }

  if (/\b(go home|open home|home)\b/.test(clean)) {
    return route(input, "Open Home / Command Center.", [
      action(input, "nav.home", "Open Home", "Navigate to the assistant command center.", { speakText: "Opening Home." }),
    ]);
  }

  if (/\b(open|go to|show)\s+(reader|documents?|reading)\b/.test(clean) || clean === "documents") {
    return route(input, "Open Reader / Reading & Comprehension.", [
      action(input, "nav.reader", "Open Reader", "Navigate to documents, TTS, parsing, and saved passages.", { speakText: "Opening Reader." }),
    ]);
  }

  if (/\b(import|upload|open)\s+(a\s+)?pdf\b/.test(clean)) {
    return route(input, "Prepare PDF import in Reader.", [
      action(input, "document.import_pdf_prompt", "Import PDF", "Open Reader and use the existing PDF import controls.", { speakText: "Opening PDF import." }),
    ]);
  }

  if (/\b(import|paste|add)\s+text\b/.test(clean)) {
    return route(input, "Open the text import flow.", [
      action(input, "document.import_text_prompt", "Import Text", "Open the existing paste-text document flow.", { speakText: "Opening text import." }),
    ]);
  }

  if (/\b(read a document|read document)\b/.test(clean)) {
    return route(input, "Open Reader so you can choose or import a document.", [
      action(input, "nav.reader", "Open Reader", "Navigate to the reading workspace.", { speakText: "Opening Reader." }),
    ]);
  }

  if (/\b(open|go to|show)\s+projects?\b/.test(clean) || /\bproject workspace\b/.test(clean)) {
    return route(input, "Open Projects.", [
      action(input, "nav.projects", "Open Projects", "Navigate to research workspaces and Project Chat.", { speakText: "Opening Projects." }),
    ]);
  }

  if (/\b(open project chat|project chat)\b/.test(clean)) {
    return route(input, "Open Projects for Project Chat.", [
      action(input, "project.open_active_chat", "Open Project Chat", "Open Projects. Project Chat stays inside the project workspace.", { speakText: "Opening Project Chat." }),
    ]);
  }

  if (/\b(open|show|go to)\s+(notes|obsidian)\b/.test(clean)) {
    return route(input, "Open Notes / Obsidian surfaces.", [
      action(input, "nav.notes", "Open Notes", "Navigate to saved notes and Obsidian preview surfaces.", { speakText: "Opening Notes." }),
    ]);
  }

  if (/\b(plan my day|day plan|what should i do today|help me organize my day)\b/.test(clean)) {
    return route(input, "Prepare a local day plan.", [
      action(input, "day.plan", "Plan my day", "Use local Zayn tasks and visible app context to suggest a focused day plan. No calendar or reminder access is used.", {
        fallbackLabel: "Local deterministic planner",
        speakText: "I've created a plan for your day.",
      }),
    ]);
  }

  if (/\bmorning briefing\b/.test(clean)) {
    return route(input, "Open the local Morning Briefing.", [
      action(input, "day.morning_briefing", "Open Morning Briefing", "Show the local briefing: tasks, recent work, weak points, and open loops. External calendar/reminders are future-only.", {
        speakText: "Here is your morning briefing.",
      }),
    ]);
  }

  if (/\b(show|open|list)\s+(tasks?|todos?|follow[- ]?ups?)\b/.test(clean)) {
    return route(input, "Open local tasks.", [
      action(input, "task.list", "Open Tasks", "Navigate to local follow-ups and day focus.", { speakText: "Opening Tasks." }),
    ]);
  }

  if (/\b(today's tasks|tasks due today|due today)\b/.test(clean)) {
    return route(input, "Show tasks due today.", [
      action(input, "task.show_today", "Show tasks due today", "Open Tasks filtered around today's local follow-ups.", {
        payload: { filter: "today" },
      }),
    ]);
  }

  if (/\b(overdue tasks|tasks overdue|what is overdue)\b/.test(clean)) {
    return route(input, "Show overdue local tasks.", [
      action(input, "task.show_overdue", "Show overdue tasks", "Open Tasks filtered around overdue local follow-ups.", {
        payload: { filter: "overdue" },
      }),
    ]);
  }

  if (/\b(clear completed|archive completed|hide completed)\b/.test(clean)) {
    return route(input, "Prepare to archive completed tasks.", [
      action(input, "task.clear_completed", "Archive completed tasks", "Move completed local tasks out of the active list. This only updates Zayn's local task store.", {
        safetyClass: "internal_write_requires_confirmation",
        status: "needs_confirmation",
        confirmationRequired: true,
        canExecute: true,
      }),
    ]);
  }

  if (/\b(complete|finish|mark done|mark as done|done with)\b/.test(clean)) {
    const query = extractTaskQuery(clean);
    return route(input, query ? `Complete "${query}".` : "Which task should be completed?", [
      action(input, "task.complete", "Complete local task", query ? "Find the matching open local task and mark it completed." : "A task title or phrase is needed.", {
        safetyClass: "internal_write_requires_confirmation",
        status: query ? "needs_confirmation" : "missing_context",
        confirmationRequired: true,
        canExecute: Boolean(query),
        disabledReason: query ? null : "Say which local task should be completed.",
        payload: { query },
      }),
    ], query ? "medium" : "low", query ? null : "Which task should Zayn complete?");
  }

  if (/\b(reopen|restart)\b/.test(clean)) {
    const query = extractTaskQuery(clean);
    return route(input, query ? `Reopen "${query}".` : "Which task should be reopened?", [
      action(input, "task.reopen", "Reopen local task", query ? "Find the matching completed local task and reopen it." : "A task title or phrase is needed.", {
        safetyClass: "internal_write_requires_confirmation",
        status: query ? "needs_confirmation" : "missing_context",
        confirmationRequired: true,
        canExecute: Boolean(query),
        disabledReason: query ? null : "Say which local task should be reopened.",
        payload: { query },
      }),
    ], query ? "medium" : "low", query ? null : "Which task should Zayn reopen?");
  }

  if (/\b(add task|create task|make a task|make task|remind me to|reminder to|todo|follow[- ]?up)\b/.test(clean)) {
    const title = extractTaskTitle(clean) || "Untitled task";
    const isReminder = /\b(remind me|reminder)\b/.test(clean);
    const kind = /\bfollow[- ]?up\b/.test(clean) ? "follow_up" : "task";
    const actions = [
      action(input, "task.create_proposal", "Create local task", `Proposed local task: "${title}". Confirming saves to Zayn's local task store only, not Obsidian or Apple Reminders.`, {
        safetyClass: "internal_write_requires_confirmation",
        status: "needs_confirmation",
        confirmationRequired: true,
        canExecute: true,
        disabledReason: null,
        payload: { title, kind, due_text: dueTextFor(clean), source: "ask_zayn", userAskedForReminder: isReminder },
      }),
    ];
    if (isReminder) {
      actions.push(future(input, "reminder.create_future", "System reminder future", "Zayn can later create Apple/system reminders after explicit permission and confirmation. This phase creates local Zayn tasks only.", "external_write_future"));
    }
    return route(input, "Prepare a local task proposal.", actions);
  }

  if (/\b(open|show|go to)\s+settings\b/.test(clean) || /\b(deepseek settings|model settings|change model|change voice|microsoft tts|voice settings|tts settings|ocr settings|parser settings|obsidian settings|privacy settings|advanced settings)\b/.test(clean)) {
    const target = settingsActionFor(clean);
    return route(input, target.label, [
      action(input, target.id, target.label, "Open Settings and focus the relevant capability area.", {
        payload: { target: target.target },
      }),
    ]);
  }

  if (/\b(explain this|explain selected passage|explain this passage|what does this mean|explain that part)\b/.test(clean)) {
    const targetText = context.selectedPassageText || context.lastReadPassage || context.activeSegmentText;
    if (!targetText) {
      return route(input, "I need an active document or selected passage first.", [
        missingContext(input, "document.explain_selection", "Explain selected passage", "No passage selected or active segment found. Open Reader and select text first."),
      ], "medium");
    }
    return route(input, "Explain the context using the document assistant.", [
      action(input, "document.explain_selection", "Explain that part", `Explaining: "${targetText.slice(0, 50)}..."`, {
        modelRole: "document_explanation",
        payload: { 
          question: `Explain this passage: "${targetText}"`,
          targetText
        },
      }),
    ]);
  }

  if (research.intent === "document_question") {
    if (!context.activeDocumentId && !context.selectedPassageText && !context.lastReadPassage) {
      return route(input, "A document is needed first.", [
        missingContext(input, "document.answer_question", "Ask current document", "Open Reader and select a document or passage first."),
      ], "medium");
    }
    const targetText = context.selectedPassageText || context.lastReadPassage || context.activeSegmentText;
    const question = research.question || "Answer from the current document.";
    return route(input, "Ask the current document with visible context.", [
      action(input, "document.answer_question", "Ask current document", "Use the active document or selected passage as context. No note will be written.", {
        modelRole: "document_explanation",
        payload: { 
          question,
          contextText: targetText 
        },
      }),
    ]);
  }

  if (/\b(summarize this document|summarize this reading|summarize current document)\b/.test(clean)) {
    if (!context.activeDocumentId) {
      return route(input, "A document is needed first.", [
        missingContext(input, "document.summarize_current", "Summarize current document", "No active document. Open Reader and select a document first."),
      ], "medium");
    }
    const isLarge = (context.activeDocumentSegmentCount ?? 0) > 300;
    if (isLarge) {
      return route(input, "Large document summary requires chunking.", [
        action(input, "document.summarize_current", "Summarize current document", "Full-document chunked summary will be added later. Zayn will summarize the current active segment and surrounding area for now.", {
          modelRole: "summarization",
          payload: { question: "Summarize the current reading area." },
        }),
      ]);
    }
    return route(input, "Prepare a current-document summary.", [
      action(input, "document.summarize_current", "Summarize current document", "Open the document assistant summary path. No notes will be written.", {
        modelRole: "summarization",
        payload: { question: "Summarize the current document." },
      }),
    ]);
  }

  if (/\b(read this aloud|speak this|read selected text|start reading|read aloud)\b/.test(clean)) {
    if (!context.selectedPassageText && !context.activeSegmentId) {
      return route(input, "Readable text is needed first.", [
        missingContext(input, "tts.speak_selected", "Read selected text aloud", "No passage or active segment is selected. Open Reader and select text first."),
      ], "medium");
    }
    return route(input, "Prepare read-aloud safely.", [
      action(input, "tts.speak_selected", "Read selected text aloud", "Audio generation requires confirmation and will use existing Reader playback controls.", {
        safetyClass: "audio_generation_requires_confirmation",
        status: "needs_confirmation",
        confirmationRequired: true,
        canExecute: true,
        voiceProvider: "Microsoft TTS",
        disabledReason: null,
        payload: { previewOnly: true },
      }),
    ]);
  }

  if (research.intent === "project_summary" || /\b(project state|summarize this project|summarize project state|summarize project)\b/.test(clean)) {
    if (!context.activeProjectId) {
      return route(input, "A project is needed first.", [
        missingContext(input, "voice.research_clarify_context", "Choose a project", "No active project. Open or select a project first."),
      ], "medium");
    }
    return route(input, "Run the existing Project State tool.", [
      action(input, "project.summarize_state", "Summarize project state", "Use the existing read-only Project State tool and show the result here.", {
        modelRole: "project_synthesis",
        fallbackLabel: "Project tool fallback",
        payload: { projectId: context.activeProjectId },
      }),
    ]);
  }

  if (research.intent === "project_summarize_active_source") {
    if (!context.activeProjectId || !context.activeSourceId) {
       return route(input, "I need an active project and source to summarize.", [
          missingContext(input, "project.summarize_active_source", "Summarize source", "Open a project and select a source first."),
       ], "medium");
    }
    return route(input, `Summarizing the active source: ${context.activeSourceTitle || "unnamed source"}.`, [
      action(input, "project.summarize_active_source", "Summarize source", `Summarize "${context.activeSourceTitle}" using project context.`, {
        modelRole: "summarization",
        payload: { projectId: context.activeProjectId, sourceId: context.activeSourceId },
      }),
    ]);
  }

  if (research.intent === "project_answer_active_question") {
    if (!context.activeProjectId || !context.activeQuestion) {
      return route(input, "I need an active project and a question to answer.", [
        missingContext(input, "project.answer_active_question", "Answer active question", "Open a project and set an active question first."),
      ], "medium");
    }
    return route(input, `Answering the project question: "${context.activeQuestion}".`, [
      action(input, "project.answer_active_question", "Answer active question", "Use all project sources to attempt an answer to the active question.", {
        modelRole: "project_synthesis",
        payload: { projectId: context.activeProjectId, question: context.activeQuestion },
      }),
    ]);
  }

  if (research.intent === "project_show_active_question" || /\b(active question|show question|current project question)\b/.test(clean)) {
    if (!context.activeProjectId) {
      return route(input, "A project is needed first.", [
        missingContext(input, "project.show_active_question", "Show active question", "No active project. Open Projects first."),
      ], "medium");
    }
    return route(input, "Show the active project question.", [
      action(input, "project.show_active_question", "Show active question", context.activeQuestion || "No active question is set for this project.", {
        payload: { projectId: context.activeProjectId },
      }),
    ]);
  }

  if (research.intent === "project_show_evidence") {
     if (!context.activeProjectId) {
        return route(input, "A project is needed first.", [
          missingContext(input, "project.show_evidence", "Show evidence", "No active project. Open Projects first."),
        ], "medium");
     }
     return route(input, "Finding evidence for the current claim.", [
       action(input, "project.show_evidence", "Show evidence", "Extract and display source snippets that support the current discussion.", {
         payload: { projectId: context.activeProjectId },
       }),
     ]);
  }

  if (research.intent === "project_save_synthesis_preview") {
     if (!context.activeProjectId) {
        return route(input, "A project is needed first.", [
          missingContext(input, "project.save_synthesis_preview", "Save synthesis", "No active project. Open Projects first."),
        ], "medium");
     }
     return route(input, "Preparing an Obsidian preview of your synthesis.", [
       action(input, "project.save_synthesis_preview", "Save synthesis", "Prepare an Obsidian preview of the current research synthesis. Nothing is written until Apply.", {
         safetyClass: "obsidian_preview_apply",
         payload: { projectId: context.activeProjectId },
       }),
     ]);
  }

  if (research.intent === "project_save_to_working_memory_preview") {
    if (!context.activeProjectId) {
      return route(input, "A project is needed first.", [
        missingContext(input, "project.save_to_working_memory_preview", "Save to memory", "No active project. Open Projects first."),
      ], "medium");
    }
    return route(input, "Proposing an update to Working Memory.", [
      action(input, "project.save_to_working_memory_preview", "Save to memory", "Draft an update to the project's working memory based on this result.", {
        safetyClass: "project_memory_requires_confirmation",
        payload: { projectId: context.activeProjectId },
      }),
    ]);
  }

  if (research.intent === "project_create_memory_proposal") {
    if (!context.activeProjectId) {
      return route(input, "A project is needed first.", [
        missingContext(input, "project.create_memory_proposal", "Propose memory", "No active project. Open Projects first."),
      ], "medium");
    }
    return route(input, "Extracting new project memory items.", [
      action(input, "project.create_memory_proposal", "Propose project memory", "Identify and propose key facts or decisions to add to project memory.", {
        safetyClass: "project_memory_requires_confirmation",
        payload: { projectId: context.activeProjectId },
      }),
    ]);
  }

  if (/\b(project map|show map|open map)\b/.test(clean)) {
    if (!context.activeProjectId) {
      return route(input, "A project is needed first.", [
        missingContext(input, "project.show_map", "Show Project Map", "No active project. Open Projects first."),
      ], "medium");
    }
    return route(input, "Open Projects for the Project Map.", [
      action(input, "project.show_map", "Show Project Map", "Open Projects. Project Map changes remain proposal/confirmation based.", {
        payload: { projectId: context.activeProjectId },
      }),
    ]);
  }

  if (/\b(memory proposals?|project memory|working memory)\b/.test(clean)) {
    if (!context.activeProjectId) {
      return route(input, "A project is needed first.", [
        missingContext(input, "project.show_memory_proposals", "Show memory proposals", "No active project. Open Projects first."),
      ], "medium");
    }
    return route(input, "Open Projects for memory proposals.", [
      action(input, "project.show_memory_proposals", "Show memory proposals", "Open Projects. Zayn will not update Project Memory silently.", {
        safetyClass: "project_memory_requires_confirmation",
        payload: { projectId: context.activeProjectId },
      }),
    ]);
  }

  if (research.intent === "compare_sources" || /\b(compare sources)\b/.test(clean)) {
    if (!context.activeProjectId) {
      return route(input, "A project is needed first.", [
        missingContext(input, "voice.research_clarify_context", "Choose a project", "No active project. Open or select a project first."),
      ], "medium");
    }
    return route(input, "Run the existing Compare Sources project tool.", [
      action(input, "project.compare_sources", "Compare sources", "Use the read-only project comparison helper and show the result here. No Project Map, Project Memory, or Obsidian write happens.", {
        modelRole: "project_synthesis",
        fallbackLabel: "Deterministic project comparison",
        payload: { projectId: context.activeProjectId, question: research.question },
      }),
    ]);
  }

  if (research.intent === "find_tensions" || /\b(find tensions)\b/.test(clean)) {
    if (!context.activeProjectId) {
      return route(input, "A project is needed first.", [
        missingContext(input, "voice.research_clarify_context", "Choose a project", "No active project. Open or select a project first."),
      ], "medium");
    }
    return route(input, "Run the existing Find Tensions project tool.", [
      action(input, "project.find_tensions", "Find tensions", "Use the read-only project tensions helper and show possible tensions for review. No Project Map, Project Memory, or Obsidian write happens.", {
        modelRole: "project_synthesis",
        fallbackLabel: "Deterministic project tensions",
        payload: { projectId: context.activeProjectId, question: research.question },
      }),
    ]);
  }

  if (research.intent === "synthesis_preview" || /\b(create synthesis preview|synthesis preview)\b/.test(clean)) {
    if (!context.activeProjectId) {
      return route(input, "A project is needed first.", [
        missingContext(input, "voice.research_clarify_context", "Choose a project", "No active project. Open or select a project first."),
      ], "medium");
    }
    return route(input, "Prepare a project synthesis preview.", [
      action(input, "project.create_synthesis_preview", "Create synthesis preview", "Prepare a source-grounded project synthesis preview. Nothing is written to Obsidian or Project Memory until you apply it from the visible preview.", {
        safetyClass: "obsidian_preview_apply",
        payload: {
          projectId: context.activeProjectId,
          userGoal: research.question,
          titleHint: extractTopicAfter(clean, /\b(?:about|on|for)\s+(.+)/),
        },
      }),
    ]);
  }

  if (research.intent === "find_relevant_sources" || /\b(find useful sources|find relevant sources|sources about|find sources)\b/.test(clean)) {
    if (!context.activeProjectId) {
      return route(input, "A project is needed first.", [
        missingContext(input, "voice.research_clarify_context", "Choose a project", "No active project. Open or select a project first."),
      ], "medium");
    }
    const topic = extractTopicAfter(clean, /\b(?:about|on|for)\s+(.+)/) || research.question;
    return route(input, "Search local project sources.", [
      action(input, "project.find_relevant_sources", "Find relevant sources", "Search existing project sources and parsed snippets. No external web search is used.", {
        payload: { projectId: context.activeProjectId, question: topic },
      }),
    ]);
  }

  if (research.intent === "trace_term" || /\b(trace( term)?|find .+ in (this )?project)\b/.test(clean)) {
    const term = research.term || extractTraceTerm(clean);
    if (!context.activeProjectId || !term) {
      return route(input, "A project and term are needed first.", [
        missingContext(input, !context.activeProjectId ? "voice.research_clarify_context" : "project.trace_term", !context.activeProjectId ? "Choose a project" : "Trace term", !context.activeProjectId ? "No active project. Open or select a project first." : "No term provided.", {
          term,
        }),
      ], "medium", !term ? "Which term should Zayn trace?" : null);
    }
    return route(input, `Trace "${term}" in the active project.`, [
      action(input, "project.trace_term", "Trace term", "Use the existing Trace Term project tool and show the result here.", {
        modelRole: "fast_routing",
        fallbackLabel: "Deterministic project trace",
        payload: { projectId: context.activeProjectId, term },
      }),
    ]);
  }

  if (/\b(show note preview|open note preview|pending note|note preview center)\b/.test(clean)) {
    return route(input, "Open Notes for preview/apply review.", [
      action(input, "obsidian.open_preview_center", "Open note preview center", "Open Notes / Obsidian Preview. No vault write happens from navigation."),
    ]);
  }

  if (/\b(apply this note|apply note|create this note in obsidian|write this preview)\b/.test(clean)) {
    return route(input, "Applying notes requires the visible Notes confirmation.", [
      action(input, "obsidian.apply_preview_requires_confirmation", "Apply from Notes", "Open Notes and use the explicit Apply button on a generated preview. Zayn will not write directly from this command.", {
        safetyClass: "obsidian_preview_apply",
      }),
    ]);
  }

  if (/\b(discard preview|cancel note preview|throw away note preview)\b/.test(clean)) {
    return route(input, "Discard note previews from the Notes surface.", [
      action(input, "obsidian.open_preview_center", "Open Notes to discard preview", "Open Notes, where pending previews can be reviewed or discarded. No vault write happened."),
    ]);
  }

  if (/\b(make|take|draft)\s+(a\s+)?note\b/.test(clean) || /\bnote\s+this\b/.test(clean) || /\bwrite\s+this\s+down\b/.test(clean) || /\bsave\s+(that|it|this)\s+as\s+(a\s+)?note\b/.test(clean)) {
    const prod = resolveProductiveContext(context);
    if (!prod.text) {
      return route(input, "I need something to save as a note first.", [
        missingContext(input, "notes.create_preview", "Draft note", "No selection or recent context found to turn into a note."),
      ], "medium", "What would you like Zayn to note down?");
    }
    return route(input, "Preparing a note preview.", [
      action(input, "notes.create_preview", "Draft note", `Drafting note from ${prod.title}. Zayn never writes to Obsidian without review.`, {
        safetyClass: "obsidian_preview_apply",
        payload: { 
          title: prod.title,
          content: prod.text,
          source: prod.source,
          autoNote: true 
        },
      }),
    ]);
  }

  if (/\b(make|create|add)\s+(a\s+)?task\b/.test(clean) || /\bturn\s+(that|it|this)\s+into\s+(a\s+)?task\b/.test(clean) || /\badd\s+(this|that|it)\s+to\s+my\s+tasks\b/.test(clean)) {
    const prod = resolveProductiveContext(context);
    const title = extractTaskTitle(clean) || prod.title || "Untitled task";
    return route(input, "Preparing a local task draft.", [
      action(input, "task.create_proposal", "Add task", `Proposed task from ${prod.source}: "${title}". Zayn only writes to your local task list after confirmation.`, {
        safetyClass: "internal_write_requires_confirmation",
        status: "needs_confirmation",
        confirmationRequired: true,
        canExecute: true,
        payload: { 
          title, 
          kind: "task", 
          due_text: dueTextFor(clean), 
          source: prod.source,
          contextText: prod.text 
        },
      }),
    ]);
  }

  if (/\bsave\s+to\s+obsidian\b/.test(clean) || /\badd\s+to\s+(my\s+)?vault\b/.test(clean) || /\bput\s+this\s+in\s+obsidian\b/.test(clean)) {
    const prod = resolveProductiveContext(context);
    if (!prod.text) {
      return route(input, "I need some context to save to Obsidian first.", [
        missingContext(input, "obsidian.create_note_preview", "Save to Obsidian", "Open Reader or select text first."),
      ], "medium");
    }
    return route(input, "Preparing an Obsidian preview.", [
      action(input, "obsidian.create_note_preview", "Save to Obsidian", `Preparing a source-grounded note from ${prod.title}. Nothing is written until you click Apply.`, {
        safetyClass: "obsidian_preview_apply",
        payload: { 
          title: prod.title,
          content: prod.text,
          source: prod.source 
        },
      }),
    ]);
  }

  if (/\bappend\s+to\s+(working\s+)?memory\b/.test(clean) || /\bremember\s+this\s+in\s+obsidian\b/.test(clean)) {
    const prod = resolveProductiveContext(context);
    return route(input, "Preparing to append to Obsidian Working Memory.", [
      action(input, "obsidian.append_working_memory_preview", "Append memory", `Append context from ${prod.title || "active area"} to your vault's Working Memory section.`, {
        safetyClass: "obsidian_preview_apply",
        payload: { 
          content: prod.text,
          source: prod.source 
        },
      }),
    ]);
  }

  if (research.intent === "save_last_result" || /\b(save this explanation|save this project summary|save this trace result|save this day plan|save my morning briefing|knowledge note|create project note|create source note|create universal note|send this to my vault|knowledge weave this)\b/.test(clean)) {
    const id: ZaynCommandActionId = /\b(project note)\b/.test(clean)
      ? "obsidian.create_project_note_preview"
      : /\b(source note)\b/.test(clean)
        ? "obsidian.create_source_note_preview"
        : /\b(universal note)\b/.test(clean)
          ? "obsidian.create_universal_note_preview"
          : "obsidian.create_note_preview";
    
    const lastActionId = context.conversationMemory?.lastActionId;
    const lastSummary = context.conversationMemory?.lastAssistantResultSummary;

    return route(input, "Prepare an Obsidian preview action.", [
      action(input, id, "Create note preview", "Open Notes with the available capture source. Zayn never writes to Obsidian without preview and confirmation.", {
        safetyClass: "obsidian_preview_apply",
        payload: { 
          relatedActionId: lastActionId,
          lastResultSummary: lastSummary 
        },
      }),
    ]);
  }

  if (/\b(search youtube|youtube|find a youtube video|search the web|learning material)\b/.test(clean)) {
    return route(input, "Search learning is a later phase.", [
      future(input, "youtube.search_future", "YouTube/search future", "Zayn will not browse or search without the later permissioned learning-search assistant.", "external_read_future", {
        query: clean.replace(/\b(search youtube for|search youtube|find a youtube video|search the web for|search the web)\b/g, "").trim(),
      }),
    ]);
  }

  if (/\b(add calendar event|schedule|put on my calendar|calendar)\b/.test(clean)) {
    return route(input, "Calendar actions are future and permissioned.", [
      future(input, "calendar.create_event_future", "Calendar event future", "Zayn can later extract event details and ask for confirmation, but Calendar is not connected now.", "external_write_future", {
        roughIntent: clean,
      }),
    ]);
  }

  if (/\b(notification|notify me|alert me)\b/.test(clean)) {
    return route(input, "Notifications are future and permissioned.", [
      future(input, "notification.schedule_future", "Notification future", "Zayn can later schedule local notifications after explicit opt-in. No notification was scheduled.", "external_write_future", {
        roughIntent: clean,
      }),
    ]);
  }

  if (/\b(use voice|push to talk|talk to zayn|speak to zayn|microphone)\b/.test(clean)) {
    return route(input, "Use in-app push-to-talk with transcript review.", [
      action(input, "voice.open_push_to_talk", "Use push-to-talk", "Open the in-app voice input surface or show its status. Zayn records only after you press Talk, and transcripts do not run until you send them.", {
        payload: { voiceInput: "companion_push_to_talk" },
      }),
    ]);
  }

  if (/\b(hey zayn|wake word|always listen|listen in the background|background listening|clap)\b/.test(clean)) {
    return route(input, "Wake word, clap, and background listening are not enabled.", [
      future(input, "wake_word_future", "Wake word future", "Wake word, clap detection, and background listening would require explicit opt-in in a later phase. No background microphone listener is active.", "unavailable_future"),
    ]);
  }

  if (/\b(read my email|open mail|mail)\b/.test(clean)) {
    return route(input, "Mail access is not connected.", [
      future(input, "mail.read_future", "Mail future", "Mail access is a later permissioned integration. No Mail data was accessed.", "external_read_future"),
    ]);
  }

  if (/\b(send email|send an email|email professor|write email)\b/.test(clean)) {
    const registry = searchActionsByAlias(clean).find((item) => item.id === "send_email_future");
    return route(input, "Email actions are future and permissioned.", [
      registry
        ? registryInfoAction(input, registry)
        : future(input, "mail.read_future", "Email future", "Mail/email access is a later permissioned integration. No email was sent.", "external_write_future"),
    ]);
  }

  if (/\b(control browser|browser automation|open browser)\b/.test(clean)) {
    return route(input, "Browser automation is not connected.", [
      future(input, "browser.automation_future", "Browser automation future", "Browser control is a later permissioned integration. No browser was controlled.", "external_read_future"),
    ]);
  }

  if (/\b(claude code|run codex|developer task)\b/.test(clean)) {
    return route(input, "Developer task execution is not active.", [
      future(input, "claude_code.spawn_future", "Developer action future", "Zayn may later prepare prompts first. It does not spawn developer tools now.", "external_write_future"),
    ]);
  }

  if (/\b(open|show)\s+companion\b/.test(clean) || /\bsummon zayn\b/.test(clean) || /\bshow sidebar\b/.test(clean)) {
    return route(input, "Opening Companion.", [
      action(input, "companion.open", "Open Companion", "Show the Zayn Companion panel."),
    ]);
  }

  if (/\b(hide|close|dismiss)\s+companion\b/.test(clean) || /\b(hide|close)\s+sidebar\b/.test(clean) || /\bdismiss zayn\b/.test(clean)) {
    return route(input, "Hiding Companion.", [
      action(input, "companion.hide", "Hide Companion", "Dismiss the Zayn Companion panel."),
    ]);
  }

  if (/\bexpand\b/.test(clean) || /\bmake bigger\b/.test(clean) || /\bfull sidebar\b/.test(clean)) {
    return route(input, "Expanding sidebar.", [
      action(input, "companion.expand", "Expand Companion", "Make the Companion panel full width."),
    ]);
  }

  if (/\bcollapse\b/.test(clean) || /\bmake smaller\b/.test(clean)) {
    return route(input, "Collapsing sidebar.", [
      action(input, "companion.collapse", "Collapse Companion", "Collapse the Companion panel."),
    ]);
  }

  if (/\b(clear conversation|reset chat|start over)\b/.test(clean)) {
    return route(input, "Clearing conversation.", [
      action(input, "companion.clear_conversation", "Clear Conversation", "Reset the current conversation history."),
    ]);
  }

  if (/\b(pause wake|stop listening|hold on|pause zayn)\b/.test(clean)) {
    return route(input, "Pausing wake detection.", [
      action(input, "voice.pause_wake", "Pause Wake", "Temporarily stop listening for the wake phrase."),
    ]);
  }

  if (/\b(resume wake|start listening again|wake up|resume zayn)\b/.test(clean)) {
    return route(input, "Resuming wake detection.", [
      action(input, "voice.resume_wake", "Resume Wake", "Start listening for the wake phrase again."),
    ]);
  }

  if (/\b(go to sleep|goodnight|shut down voice)\b/.test(clean)) {
    return route(input, "Going to sleep.", [
      action(input, "voice.sleep", "Go to Sleep", "End the session and pause wake detection."),
    ]);
  }

  if (/\b(show voice diagnostics|show wake status|background wake status|diagnostics)\b/.test(clean)) {
    return route(input, "Showing diagnostics.", [
      action(input, "voice.show_diagnostics", "Show Diagnostics", "Display the background wake and reliability diagnostics."),
    ]);
  }

  // --- Daily Assistant ---

  if (/\b(morning briefing|give me a briefing|day looking like)\b/.test(clean)) {
    return route(input, "Preparing your local briefing.", [
      action(input, "daily.morning_briefing", "Morning Briefing", "Get a summary of your local tasks and project state."),
    ]);
  }

  if (/\b(plan my day|help me plan today|day plan)\b/.test(clean)) {
    return route(input, "Let's plan your day.", [
      action(input, "daily.plan_day", "Plan My Day", "Create a suggested local schedule for today."),
    ]);
  }

  if (/\b(what should i work on next|what's next|next task)\b/.test(clean)) {
    return route(input, "Let's see what's next.", [
      action(input, "daily.next_action", "Next Action", "Identify the most important next step in your local list."),
    ]);
  }

  if (/\b(review my tasks|show my tasks|task review)\b/.test(clean)) {
    return route(input, "Opening your local tasks for review.", [
      action(input, "daily.review_tasks", "Review Tasks", "Review your open local tasks and follow-ups."),
    ]);
  }

  if (/\b(help me focus|start a focus session|give me a focus plan|focus)\b/.test(clean)) {
    return route(input, "Preparing a focus plan.", [
      action(input, "daily.focus_session_preview", "Focus Plan", "Draft a plan for a focused deep-work session."),
    ]);
  }

  if (/\b(review today|end of day review|how did i do today)\b/.test(clean)) {
    return route(input, "Let's review today's progress.", [
      action(input, "daily.end_of_day_review", "Review Today", "Summarize completed tasks and remaining loops."),
    ]);
  }

  if (/\b(turn this plan into tasks|make tasks from that plan|save this daily plan)\b/.test(clean)) {
    return route(input, "Drafting tasks from your plan.", [
      action(input, "daily.convert_plan_to_tasks", "Draft tasks", "Turn your daily plan blocks into reviewed task drafts."),
    ]);
  }

  // --- Multi-step Planning ---

  if (/\b(start|run|do|begin)\s+(the\s+)?plan\b/.test(clean) || /\bgo\s+ahead\b/.test(clean)) {
    // If we have an active plan, this is already handled by plan.start
    // But if we have a single pending confirmation, we should handle that too.
    if (!context.conversationMemory?.studySession?.isActive && context.conversationMemory?.lastSafetyDecision === "needs_confirmation") {
       return route(input, "Confirming.", [
         action(input, context.conversationMemory.lastActionId as any, "Confirm action", "Executing the pending action after voice confirmation.", {
           status: "ready",
           confirmationRequired: false,
         }),
       ]);
    }
    return route(input, "Starting the plan.", [
      action(input, "plan.start", "Start plan", "Begin executing the prepared sequence of actions."),
    ]);
  }

  if (/^(yes|confirm|do it|go ahead|yep|yeah|sure)\b/.test(clean)) {
     if (context.conversationMemory?.lastSafetyDecision === "needs_confirmation") {
        return route(input, "Confirmed.", [
          action(input, context.conversationMemory.lastActionId as any, "Confirm", "Executing after voice confirmation.", {
            status: "ready",
            confirmationRequired: false,
          }),
        ]);
     }
  }

  if (/\b(next|continue)\s+(the\s+)?plan\b/.test(clean) || /\b(run\s+)?next\s+step\b/.test(clean) || /\byes\s+continue\b/.test(clean)) {
    return route(input, "Running next step.", [
      action(input, "plan.next_step", "Next plan step", "Continue to the next part of your prepared plan."),
    ]);
  }

  if (/\bskip\b/.test(clean) && /\bstep\b/.test(clean)) {
    return route(input, "Skipping step.", [
      action(input, "plan.skip_step", "Skip step", "Move to the next part of the plan without running this one."),
    ]);
  }

  if (/\bcancel\b/.test(clean) && /\bplan\b/.test(clean)) {
    return route(input, "Canceling plan.", [
      action(input, "plan.cancel", "Cancel plan", "Discard the current multi-step plan."),
    ]);
  }

  // Check for new multi-step request
  const plan = planActionSequence(input.command, context);
  if (plan) {
    return route(input, plan.speechSummary, [
      action(input, "assistant.make_plan", plan.title, plan.safetySummary, {
        payload: { plan },
      }),
    ]);
  }

  if (/\b(how are you|how's it going|how are things|hello|hi|hey|good morning|good afternoon|good evening|good day)\b/.test(clean)) {
    return route(input, "I'm doing well, thank you for asking. I'm ready to help you with your reading and research.", [
      action(input, "assistant.answer_general", "Zayn Assistant", "I'm your local assistant. You can ask me to open Reader, plan your day, or help with your projects.", {
        resultSummary: "Zayn is ready.",
        resultMarkdown: "I'm a local-first assistant focused on privacy and research. I can currently help you:\n\n1. **Manage Reader**: 'Open Reader', 'Summarize this section'.\n2. **Manage Projects**: 'Show my project', 'Compare sources'.\n3. **Plan your day**: 'Give me a briefing', 'Review my tasks'.\n4. **Take notes**: 'Make a note', 'Save to Obsidian'.",
        status: "completed",
        executionStatus: "succeeded",
        speakText: "I'm doing well, thank you. How can I help with your research today?",
      }),
    ], "high");
  }

  if (/\b(what can you do|help me|what are your capabilities|what is this|about zayn)\b/.test(clean)) {
    return route(input, "I am Zayn, your research and learning assistant.", [
      action(input, "assistant.answer_general", "Zayn Capabilities", "Here is what I can do locally right now.", {
        resultSummary: "Zayn capabilities ready.",
        resultMarkdown: "I can assist you with your reading, research, and daily planning using only your local data. Try commands like:\n\n- 'Open Reader' or 'Show my projects'\n- 'Summarize this source' or 'Trace this term'\n- 'Plan my day' or 'Morning briefing'\n- 'Make a note' or 'Add a task'",
        status: "completed",
        executionStatus: "succeeded",
        speakText: "I can help you manage documents, research projects, tasks, and notes locally. You can ask me to open Reader or projects anytime.",
      }),
    ], "high");
  }

  return route(
    input,
    "Prepare a concise assistant answer.",
    [
      action(input, "assistant.answer_general", "Answer with Zayn Brain", "Use the configured serious reasoning role for a concise answer. No actions will be executed.", {
        modelRole: "serious_reasoning",
        payload: { question: input.command },
        speakText: "I've found an answer for you.",
      }),
    ],
    "medium",
    "Try a command like 'open reader', 'trace term fiqh', or 'change voice'.",
  );
}
