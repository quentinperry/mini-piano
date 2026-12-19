// Moteur de quiz partagé : question, réponse, série, session, enchaînement auto.
import { useCallback, useEffect, useState } from "react";

export function useQuiz({ makeQuestion, correctChoice, onAnswer, autoNextMs = 1400 }) {
  const [question, setQuestion] = useState(makeQuestion);
  const [selected, setSelected] = useState(null);
  const [streak, setStreak] = useState(0);
  const [session, setSession] = useState({ attempts: 0, correct: 0 });

  const next = useCallback(() => {
    setQuestion(makeQuestion());
    setSelected(null);
  }, [makeQuestion]);

  useEffect(() => {
    if (selected === null) return undefined;
    const timer = setTimeout(next, autoNextMs);
    return () => clearTimeout(timer);
  }, [selected, next, autoNextMs]);

  const answer = useCallback(
    (choice) => {
      if (selected !== null) return;
      const ok = choice === correctChoice(question);
      const newStreak = ok ? streak + 1 : 0;
      setSelected(choice);
      setStreak(newStreak);
      setSession((s) => ({
        attempts: s.attempts + 1,
        correct: s.correct + (ok ? 1 : 0),
      }));
      onAnswer(question, ok, newStreak);
    },
    [selected, streak, question, correctChoice, onAnswer]
  );

  return { question, selected, streak, session, answer, next };
}
