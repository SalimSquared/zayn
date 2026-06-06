import { useCallback, useState, useMemo } from "react";
import type { StudySessionState, StudyQuestion, StudyDifficulty } from "./studyModeTypes";

const INITIAL_STATE: StudySessionState = {
  isActive: false,
  sourceType: "segment",
  sourceText: "",
  sourceTitle: "",
  questions: [],
  currentQuestionIndex: 0,
  difficulty: "normal",
  correctCount: 0,
  partialCount: 0,
  reviewCount: 0,
};

function generateDeterministicQuestions(text: string): StudyQuestion[] {
  if (!text || text.length < 20) return [];
  
  const questions: StudyQuestion[] = [];
  
  if (text.length > 50) {
    questions.push({
      id: "q1",
      text: "What is the primary argument or main idea presented in this passage?",
      answerRubric: "Identify the core thesis or topic.",
      hint: "Look at the first few sentences for the main topic.",
      explanation: "The passage discusses the key themes and context of the author's work.",
      category: "main_idea"
    });
  }
  
  if (text.includes("?") || text.length > 100) {
    questions.push({
      id: "q2",
      text: "Why do you think this specific point is important for the overall document?",
      answerRubric: "Explain the significance of this section.",
      hint: "Think about how this connects to earlier concepts.",
      explanation: "This section provides essential supporting evidence for the author's claims.",
      category: "importance"
    });
  }

  questions.push({
    id: "q3",
    text: "Can you summarize the passage in your own words briefly?",
    answerRubric: "A concise restatement of the key points.",
    hint: "Try to describe it in one or two sentences.",
    explanation: "Summarization helps consolidate the main facts and logic.",
    category: "recall"
  });

  return questions;
}

export function useStudyMode() {
  const [state, setState] = useState<StudySessionState>(INITIAL_STATE);

  const startQuiz = useCallback((sourceText: string, sourceTitle: string, sourceType: StudySessionState["sourceType"]) => {
    const questions = generateDeterministicQuestions(sourceText);
    setState({
      ...INITIAL_STATE,
      isActive: true,
      sourceText,
      sourceTitle,
      sourceType,
      questions,
      currentQuestionIndex: 0,
    });
  }, []);

  const stopQuiz = useCallback(() => {
    setState(prev => ({ ...prev, isActive: false }));
  }, []);

  const nextQuestion = useCallback(() => {
    setState(prev => {
      const nextIndex = prev.currentQuestionIndex + 1;
      if (nextIndex >= prev.questions.length) {
        return { ...prev, isActive: false };
      }
      return { ...prev, currentQuestionIndex: nextIndex, lastAnswer: undefined, lastFeedback: undefined };
    });
  }, []);

  const answerQuestion = useCallback((answer: string) => {
    setState(prev => {
      const q = prev.questions[prev.currentQuestionIndex];
      if (!q) return prev;
      
      let feedback = "Thanks for your answer. ";
      let partial = false;
      let correct = false;
      
      if (answer.length > 30) {
        feedback += "You've provided a thoughtful response. It seems to align with the main points.";
        correct = true;
      } else if (answer.length > 10) {
        feedback += "That's a good start. Can you elaborate a bit more on how it relates to the author's main point?";
        partial = true;
      } else {
        feedback += "I'm not sure that covers the question fully. Try looking at the passage again.";
      }
      
      return {
        ...prev,
        lastAnswer: answer,
        lastFeedback: feedback,
        correctCount: prev.correctCount + (correct ? 1 : 0),
        partialCount: prev.partialCount + (partial ? 1 : 0),
        reviewCount: prev.reviewCount + (!correct && !partial ? 1 : 0),
      };
    });
  }, []);

  const repeatQuestion = useCallback(() => {
    // No state change needed for repeat
  }, []);

  const changeDifficulty = useCallback((difficulty: StudyDifficulty) => {
    setState(prev => ({ ...prev, difficulty }));
  }, []);

  const currentQuestion = state.questions[state.currentQuestionIndex] || null;

  return useMemo(() => ({
    state,
    currentQuestion,
    startQuiz,
    stopQuiz,
    nextQuestion,
    repeatQuestion,
    answerQuestion,
    setDifficulty: changeDifficulty,
  }), [state, currentQuestion, startQuiz, stopQuiz, nextQuestion, repeatQuestion, answerQuestion, changeDifficulty]);
}
