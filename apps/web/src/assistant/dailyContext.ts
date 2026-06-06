import type { ContextSnapshot } from "./actionTypes";

export interface DailyBriefing {
  greeting: string;
  taskSummary: {
    total: number;
    dueToday: number;
    overdue: number;
    highPriority: number;
  };
  topTasks: string[];
  activeProject?: {
    title: string;
    question: string | null;
  };
  suggestedNextAction: string;
  pendingItems: string[];
  caveats: string[];
}

export interface FocusPlan {
  target: string;
  durationMinutes: number;
  steps: string[];
  distractionNote: string;
}

export function buildDailyBriefing(context: ContextSnapshot): DailyBriefing {
  const tasks = context.openTaskCount ?? 0;
  const dueToday = context.dueTodayTaskCount ?? 0;
  const overdue = context.overdueTaskCount ?? 0;

  const topTasks: string[] = [];
  if (context.nextTaskTitle) topTasks.push(context.nextTaskTitle);

  let suggestedNextAction = "Pick a task from your list.";
  if (overdue > 0) {
    suggestedNextAction = `Address your ${overdue} overdue task${overdue === 1 ? "" : "s"}.`;
  } else if (dueToday > 0) {
    suggestedNextAction = `Focus on today's ${dueToday} task${dueToday === 1 ? "" : "s"}.`;
  } else if (context.activeQuestion) {
    suggestedNextAction = "Continue researching your active project question.";
  }

  const pendingItems: string[] = [];
  if (context.selectedPassageText) pendingItems.push("Selected passage in Reader");
  
  const caveats: string[] = [];
  // Future: Check if calendar/email are actually connected
  caveats.push("Calendar and email are not connected yet.");

  return {
    greeting: "Good day. Here is your local briefing.",
    taskSummary: {
      total: tasks,
      dueToday,
      overdue,
      highPriority: 0, // Placeholder
    },
    topTasks,
    activeProject: context.activeProjectId ? {
      title: context.activeProjectTitle || "Active Project",
      question: context.activeQuestion,
    } : undefined,
    suggestedNextAction,
    pendingItems,
    caveats,
  };
}

export function generateFocusPlan(context: ContextSnapshot): FocusPlan {
  let target = "general tasks";
  const steps: string[] = ["Review your task list", "Choose one small item", "Work for 25 minutes"];

  if (context.activeQuestion) {
    target = "researching active question";
    steps[0] = `Focus on: ${context.activeQuestion}`;
    steps[1] = "Read through project sources";
  } else if (context.activeDocumentTitle) {
    target = `reading ${context.activeDocumentTitle}`;
    steps[0] = "Continue reading current document";
  }

  return {
    target,
    durationMinutes: 25,
    steps,
    distractionNote: "I'll keep wake detection active if you need to pause or ask a question.",
  };
}
