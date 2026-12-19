import React, { useCallback } from "react";
import { ScoreBar, ChoiceGrid, Feedback, ListenButton } from "./QuizUI";
import { useQuiz } from "../lib/useQuiz";
import { INTERVALS, randomIntervalQuestion } from "../lib/theory";
import { playMelodic, playHarmonic } from "../lib/audio";

const OPTIONS = INTERVALS.map((i) => ({ id: i.label, label: i.label }));

export function IntervalQuiz({ onRecord }) {
  const makeQuestion = useCallback(() => randomIntervalQuestion(), []);
  const correctChoice = useCallback((q) => q.interval.label, []);
  const handleAnswer = useCallback(
    (q, ok, streak) => onRecord("intervals", q.interval.label, ok, streak),
    [onRecord]
  );

  const { question, selected, streak, session, answer } = useQuiz({
    makeQuestion,
    correctChoice,
    onAnswer: handleAnswer,
  });

  const pair = [question.root, question.root + question.interval.semitones];
  const correct = question.interval.label;

  const choose = (label) => {
    if (selected !== null) return;
    playMelodic(pair);
    answer(label);
  };

  return (
    <div className="quiz-stack">
      <ScoreBar streak={streak} session={session} />
      <section className="panel question-panel">
        <h2 className="panel-title">Reconnaître un intervalle</h2>
        <p className="question-copy">Deux notes sont jouées. Quelle est la distance entre elles ?</p>
        <div className="listen-row">
          <ListenButton primary onClick={() => playMelodic(pair)}>
            Écouter les notes
          </ListenButton>
          <ListenButton onClick={() => playHarmonic(pair, 1.2)}>En harmonie</ListenButton>
        </div>
      </section>
      <ChoiceGrid
        options={OPTIONS}
        selected={selected}
        correct={correct}
        onChoose={choose}
        className="interval-choices"
      />
      <Feedback show={selected !== null} ok={selected === correct}>
        {selected === correct ? "Correct !" : `C'était une ${correct}.`}
      </Feedback>
    </div>
  );
}
