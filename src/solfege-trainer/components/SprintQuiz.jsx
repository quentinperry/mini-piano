import React, { useCallback, useEffect, useRef, useState } from "react";
import { Staff } from "./Staff";
import { ChoiceGrid } from "./QuizUI";
import {
  midiOf,
  pitchClassOf,
  noteNameOf,
  noteChoiceNameOf,
  randomNoteQuestion,
} from "../lib/theory";
import { CHROMATIC_OPTIONS, NATURAL_OPTIONS } from "../lib/noteOptions";
import { playNote } from "../lib/audio";

const SPRINT_SECONDS = 30;
const EMPTY_SESSION = { attempts: 0, correct: 0, streak: 0, bestStreak: 0 };

export function SprintQuiz({ clef, difficulty, withAccidentals, onRecord, onComplete }) {
  const makeQuestion = useCallback(
    () => randomNoteQuestion(clef, difficulty, withAccidentals),
    [clef, difficulty, withAccidentals]
  );
  const [question, setQuestion] = useState(makeQuestion);
  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState("idle");
  const [timeLeft, setTimeLeft] = useState(SPRINT_SECONDS);
  const [session, setSession] = useState(EMPTY_SESSION);
  const [result, setResult] = useState(null);

  const statusRef = useRef("idle");
  const sessionRef = useRef(EMPTY_SESSION);
  const lockedRef = useRef(false);
  const displayedSecondRef = useRef(SPRINT_SECONDS);
  const intervalRef = useRef(null);
  const nextTimerRef = useRef(null);
  const onRecordRef = useRef(onRecord);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onRecordRef.current = onRecord;
    onCompleteRef.current = onComplete;
  }, [onRecord, onComplete]);

  useEffect(() => () => {
    clearInterval(intervalRef.current);
    clearTimeout(nextTimerRef.current);
  }, []);

  const finish = useCallback(() => {
    if (statusRef.current === "done") return;
    statusRef.current = "done";
    lockedRef.current = true;
    setStatus("done");
    setTimeLeft(0);
    clearInterval(intervalRef.current);
    clearTimeout(nextTimerRef.current);

    const current = sessionRef.current;
    const finalResult = {
      attempts: current.attempts,
      correct: current.correct,
      bestStreak: current.bestStreak,
      accuracy: current.attempts ? Math.round((100 * current.correct) / current.attempts) : 0,
      notesPerMinute: Math.round((current.correct / SPRINT_SECONDS) * 60),
    };
    setResult(finalResult);
    onCompleteRef.current?.(finalResult);
  }, []);

  const startClock = useCallback(() => {
    statusRef.current = "running";
    setStatus("running");
    const startedAt = Date.now();
    displayedSecondRef.current = SPRINT_SECONDS;
    intervalRef.current = setInterval(() => {
      const remaining = Math.max(0, SPRINT_SECONDS - (Date.now() - startedAt) / 1000);
      const displayedSecond = Math.ceil(remaining);
      if (displayedSecond !== displayedSecondRef.current) {
        displayedSecondRef.current = displayedSecond;
        setTimeLeft(displayedSecond);
      }
      if (remaining <= 0) finish();
    }, 100);
  }, [finish]);

  const choose = (choice) => {
    if (lockedRef.current || statusRef.current === "done") return;
    lockedRef.current = true;
    if (statusRef.current === "idle") startClock();

    const ok = choice === pitchClassOf(question.index, question.accidental);
    const current = sessionRef.current;
    const streak = ok ? current.streak + 1 : 0;
    const nextSession = {
      attempts: current.attempts + 1,
      correct: current.correct + (ok ? 1 : 0),
      streak,
      bestStreak: Math.max(current.bestStreak, streak),
    };
    sessionRef.current = nextSession;
    setSession(nextSession);
    setSelected(choice);
    playNote(midiOf(question.index, question.accidental), 0, 0.35);
    onRecordRef.current("noteQuiz", noteNameOf(question.index, question.accidental), ok, streak);

    nextTimerRef.current = setTimeout(() => {
      if (statusRef.current !== "running") return;
      lockedRef.current = false;
      setSelected(null);
      setQuestion(makeQuestion());
    }, ok ? 180 : 450);
  };

  const replay = () => {
    clearInterval(intervalRef.current);
    clearTimeout(nextTimerRef.current);
    statusRef.current = "idle";
    sessionRef.current = EMPTY_SESSION;
    lockedRef.current = false;
    displayedSecondRef.current = SPRINT_SECONDS;
    setStatus("idle");
    setSession(EMPTY_SESSION);
    setTimeLeft(SPRINT_SECONDS);
    setSelected(null);
    setResult(null);
    setQuestion(makeQuestion());
  };

  const correct = pitchClassOf(question.index, question.accidental);
  const correctName = noteChoiceNameOf(question.index, question.accidental);
  const options = withAccidentals ? CHROMATIC_OPTIONS : NATURAL_OPTIONS;

  if (status === "done" && result) {
    return (
      <section className="panel sprint-result" aria-live="polite">
        <h2 className="panel-title">Ton sprint est terminé</h2>
        <div className="sprint-result-grid">
          <div className="sprint-result-stat">
            <strong>{result.correct}</strong>
            <span>notes justes</span>
          </div>
          <div className="sprint-result-stat">
            <strong>{result.notesPerMinute}</strong>
            <span>notes justes / minute</span>
          </div>
          <div className="sprint-result-stat">
            <strong>{result.accuracy} %</strong>
            <span>précision</span>
          </div>
        </div>
        <p className="question-copy">Tes réponses alimentent aussi la révision ciblée.</p>
        <button type="button" className="listen-button is-primary" onClick={replay} autoFocus>
          Refaire un sprint
        </button>
      </section>
    );
  }

  return (
    <div className="quiz-stack sprint-quiz">
      <div>
        <div className="sprint-hud">
          <div className="sprint-time" role="timer" aria-label={`${Math.ceil(timeLeft)} secondes restantes`}>
            <strong>{Math.ceil(timeLeft)}</strong>
            <span>secondes</span>
          </div>
          <div className="sprint-live-score">
            <strong>{session.correct}</strong>
            <span>notes justes</span>
          </div>
          <div className="sprint-live-score">
            <strong>{session.attempts}</strong>
            <span>réponses</span>
          </div>
        </div>
        <div className="sprint-seconds" aria-hidden="true">
          {Array.from({ length: SPRINT_SECONDS }, (_, index) => (
            <span key={index} className={index < Math.ceil(timeLeft) ? "is-active" : ""} />
          ))}
        </div>
      </div>

      <p className="sprint-instruction">
        {status === "idle"
          ? "Le chrono démarre à ta première réponse."
          : "Enchaîne les notes. La suivante arrive automatiquement."}
      </p>

      <div className="staff-panel">
        <h2 className="panel-title">Lis le plus de notes possible</h2>
        <Staff clef={clef} noteIndex={question.index} accidental={question.accidental} />
      </div>

      <ChoiceGrid
        options={options}
        selected={selected}
        correct={correct}
        onChoose={choose}
        className="note-choices"
        variant="piano"
      />
      <div className="sprint-feedback" role="status">
        {selected === null ? "" : selected === correct ? "Bonne réponse" : `C’était ${correctName}`}
      </div>
    </div>
  );
}
