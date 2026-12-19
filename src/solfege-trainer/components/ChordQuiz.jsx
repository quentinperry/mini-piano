import React, { useCallback } from "react";
import { ScoreBar, ChoiceGrid, Feedback, ListenButton } from "./QuizUI";
import { useQuiz } from "../lib/useQuiz";
import { CHORDS, randomChordQuestion } from "../lib/theory";
import { playHarmonic } from "../lib/audio";

const OPTIONS = CHORDS.map((c) => ({ id: c.label, label: c.label }));

export function ChordQuiz({ onRecord }) {
  const makeQuestion = useCallback(() => randomChordQuestion(), []);
  const correctChoice = useCallback((q) => q.chord.label, []);
  const handleAnswer = useCallback(
    (q, ok, streak) => onRecord("chords", q.chord.label, ok, streak),
    [onRecord]
  );

  const { question, selected, streak, session, answer } = useQuiz({
    makeQuestion,
    correctChoice,
    onAnswer: handleAnswer,
  });

  const notes = question.chord.intervals.map((i) => question.root + i);
  const correct = question.chord.label;

  const choose = (label) => {
    if (selected !== null) return;
    playHarmonic(notes);
    answer(label);
  };

  return (
    <div className="quiz-stack">
      <ScoreBar streak={streak} session={session} />
      <section className="panel question-panel">
        <h2 className="panel-title">Reconnaître un accord</h2>
        <p className="question-copy">Un accord de trois notes est joué. Lequel est-ce ?</p>
        <ListenButton primary onClick={() => playHarmonic(notes, 1.6)}>
          Écouter l'accord
        </ListenButton>
      </section>
      <ChoiceGrid
        options={OPTIONS}
        selected={selected}
        correct={correct}
        onChoose={choose}
        className="chord-choices"
      />
      <Feedback show={selected !== null} ok={selected === correct}>
        {selected === correct ? "Correct !" : `C'était un accord ${correct.toLowerCase()}.`}
      </Feedback>
    </div>
  );
}
