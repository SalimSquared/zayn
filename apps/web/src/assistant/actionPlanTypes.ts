import type { ActionSafetyClass, ContextSnapshot } from "./actionTypes";

export type ActionPlanStatus = 
  | "draft" 
  | "awaiting_review" 
  | "in_progress" 
  | "completed" 
  | "canceled" 
  | "blocked" 
  | "failed";

export type ActionPlanStepStatus = 
  | "pending" 
  | "running" 
  | "preview_ready" 
  | "awaiting_confirmation" 
  | "completed" 
  | "skipped" 
  | "blocked" 
  | "failed";

export interface ActionPlanStep {
  id: string;
  actionId: string; // The ZaynCommandActionId
  label: string;
  description: string;
  status: ActionPlanStepStatus;
  safetyClass: ActionSafetyClass;
  payload: Record<string, any>;
  resultSummary?: string;
  resultMarkdown?: string;
  errorMessage?: string;
}

export interface ActionPlan {
  id: string;
  title: string;
  originalRequest: string;
  status: ActionPlanStatus;
  steps: ActionPlanStep[];
  currentStepIndex: number;
  contextSnapshot: ContextSnapshot;
  safetySummary: string;
  speechSummary: string;
  createdAt: string;
  updatedAt: string;
}
