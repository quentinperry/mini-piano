import React, { useCallback, useEffect, useRef, useState } from "react";
import { ScoreBar, Feedback, Toggle } from "./QuizUI";
import { RhythmPattern } from "./RhythmPattern";
import { useQuiz } from "../lib/useQuiz";
import { RHYTHM_METERS, randomRhythmQuestion, rhythmDurationSeconds } from "../lib/rhythm";
import { playRhythm, stopRhythm } from "../lib/audio";

function RhythmQuizBody({ meter, difficulty, bpm, onRecord }) {
  const makeQuestion = useCallback(
    () => randomRhythmQuestion(meter, difficulty),
    [meter, difficulty]
  );
  const correctChoice = useCallback((q) => q.id, []);
  const handleAnswer = useCallback(
    (q, ok, streak) => onRecord(
      "rhythm",
      `${meter}, ${difficulty === "easy" ? "facile" : "avancé"}`,
      ok,
      streak
    ),
    [meter, difficulty, onRecord]
  );

  const { question, selected, streak, session, answer, next } = useQuiz({
    makeQuestion,
    correctChoice,
    onAnswer: handleAnswer,
    autoNextMs: 2600,
  });
  const [playing, setPlaying] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    stopRhythm();
  }, []);

  useEffect(() => {
    setPlaying(false);
    stopRhythm();
    if (timerRef.current) clearTimeout(timerRef.current);
  }, [question.id]);

  const play = () => {
    stopRhythm();
    playRhythm(question.events, bpm, question.beats, true);
    setPlaying(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setPlaying(false);
    }, rhythmDurationSeconds(question, bpm, true) * 1000 + 300);
  };

  const choose = (id) => {
    if (selected !== null) return;
    stopRhythm();
    setPlaying(false);
    answer(id);
  };

  const skip = () => {
    stopRhythm();
    setPlaying(false);
    next();
  };

  return (
    <div className="quiz-stack">
      <ScoreBar streak={streak} session={session} />
      <section className="panel rhythm-listen-panel">
        <h2 className="panel-title">Retrouve le rythme entendu</h2>
        <p className="question-copy">Écoute le précompte puis la mesure. Choisis la notation identique.</p>
        <div className="rhythm-actions">
          <button type="button" className="listen-button is-primary" onClick={play}>
            {playing ? "Recommencer l’écoute" : "Écouter la mesure"}
          </button>
          <button type="button" className="listen-button" onClick={skip}>Nouvelle mesure</button>
        </div>
        <p className="rhythm-help">Précompte : 1 mesure en {meter}. Tempo : {bpm} BPM.</p>
      </section>

      <div className="rhythm-options" role="group" aria-label="Choix de rythmes">
        {question.options.map((option) => {
          let state = "";
          if (selected !== null) {
            if (option.id === question.id) state = "is-correct";
            else if (option.id === selected) state = "is-wrong";
            else state = "is-muted";
          }
          return (
            <button
              type="button"
              key={option.id}
              className={`rhythm-option ${state}`.trim()}
              onClick={() => choose(option.id)}
              disabled={selected !== null}
              aria-label={option.name}
            >
              <RhythmPattern pattern={option} />
            </button>
          );
        })}
      </div>

      <Feedback show={selected !== null} ok={selected === question.id}>
        {selected === question.id ? `Correct : ${question.name}.` : `C'était : ${question.name}.`}
      </Feedback>
    </div>
  );
}

export function RhythmQuiz({ onRecord }) {
  const [meter, setMeter] = useState("4/4");
  const [difficulty, setDifficulty] = useState("easy");
  const [bpm, setBpm] = useState(80);

  return (
    <div className="quiz-stack">
      <div className="quiz-controls rhythm-controls">
        <Toggle
          label="Mesure"
          options={RHYTHM_METERS.map((item) => ({ id: item.id, label: item.id }))}
          value={meter}
          onChange={setMeter}
        />
        <Toggle
          label="Difficulté rythmique"
          options={[
            { id: "easy", label: "Facile" },
            { id: "hard", label: "Avancé" },
          ]}
          value={difficulty}
          onChange={setDifficulty}
        />
        <div className="tempo-control">
          <label htmlFor="rhythm-tempo">Tempo</label>
          <input
            id="rhythm-tempo"
            type="range"
            min="50"
            max="140"
            step="5"
            value={bpm}
            onChange={(event) => setBpm(Number(event.target.value))}
          />
          <span className="tempo-value">{bpm} BPM</span>
        </div>
      </div>
      <RhythmQuizBody
        key={`${meter}-${difficulty}`}
        meter={meter}
        difficulty={difficulty}
        bpm={bpm}
        onRecord={onRecord}
      />
    </div>
  );
}
