export type StudyDifficulty = "easy" | "normal" | "hard";

export interface StudyQuestion {
  id: string;
  text: string;
  answerRubric: string;
  hint: string;
  explanation: string;
  category: "main_idea" | "definition" | "importance" | "compare" | "cause_effect" | "recall";
}

export interface StudySessionState {
  isActive: boolean;
  sourceType: "selection" | "segment" | "document";
  sourceText: string;
  sourceTitle: string;
  questions: StudyQuestion[];
  currentQuestionIndex: number;
  difficulty: StudyDifficulty;
  correctCount: number;
  partialCount: number;
  reviewCount: number;
  lastAnswer?: string;
  lastFeedback?: string;
}

export type StudyModeAction =
  | { type: "START_QUIZ"; sourceText: string; sourceTitle: string; sourceType: StudySessionState["sourceType"] }
  | { type: "STOP_QUIZ" }
  | { type: "ANSWER_QUESTION"; answer: string }
  | { type: "NEXT_QUESTION" }
  | { type: "REPEAT_QUESTION" }
  | { type: "GIVE_HINT" }
  | { type: "EXPLAIN_ANSWER" }
  | { type: "SET_DIFFICULTY"; difficulty: StudyDifficulty }
  | { type: "RESET_STATS" };
