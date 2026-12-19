import React, { useCallback, useState } from "react";
import { Staff } from "./Staff";
import { SprintQuiz } from "./SprintQuiz";
import { ScoreBar, ChoiceGrid, Feedback, Toggle } from "./QuizUI";
import { useQuiz } from "../lib/useQuiz";
import {
  midiOf,
  pitchClassOf,
  noteNameOf,
  noteChoiceNameOf,
  randomNoteQuestion,
  randomReviewQuestion,
} from "../lib/theory";
import { CHROMATIC_OPTIONS, NATURAL_OPTIONS } from "../lib/noteOptions";
import { playNote } from "../lib/audio";

function NoteQuizBody({ clef, difficulty, withAccidentals, onRecord, mode, perNote }) {
  const reviewStats = mode === "review" ? perNote : null;
  const makeQuestion = useCallback(
    () => mode === "review"
      ? randomReviewQuestion(clef, difficulty, withAccidentals, reviewStats)
      : randomNoteQuestion(clef, difficulty, withAccidentals),
    [clef, difficulty, withAccidentals, mode, reviewStats]
  );
  const correctChoice = useCallback((q) => pitchClassOf(q.index, q.accidental), []);
  const handleAnswer = useCallback(
    (q, ok, streak) => onRecord("noteQuiz", noteNameOf(q.index, q.accidental), ok, streak),
    [onRecord]
  );

  const { question, selected, streak, session, answer } = useQuiz({
    makeQuestion,
    correctChoice,
    onAnswer: handleAnswer,
    autoNextMs: withAccidentals ? 1900 : 1300,
  });

  const correct = correctChoice(question);
  const correctName = noteChoiceNameOf(question.index, question.accidental);
  const options = withAccidentals ? CHROMATIC_OPTIONS : NATURAL_OPTIONS;

  const choose = (choice) => {
    if (selected !== null) return;
    playNote(midiOf(question.index, question.accidental));
    answer(choice);
  };

  return (
    <div className="quiz-stack">
      {mode === "review" && (
        <p className="review-banner">
          Révision ciblée : les notes où tu hésites reviennent plus souvent.
        </p>
      )}
      <ScoreBar streak={streak} session={session} />
      <div className="staff-panel">
        <h2 className="panel-title">Quelle note est écrite ?</h2>
        <Staff clef={clef} noteIndex={question.index} accidental={question.accidental} />
      </div>
      <p className="staff-caption">
        Clé de {clef === "treble" ? "Sol" : "Fa"},{" "}
        {difficulty === "easy" ? "notes de la portée" : "avec lignes supplémentaires"}
        {withAccidentals ? ", dièses et bémols" : ""}
      </p>
      <ChoiceGrid
        options={options}
        selected={selected}
        correct={correct}
        onChoose={choose}
        className="note-choices"
        variant="piano"
      />
      <Feedback show={selected !== null} ok={selected === correct}>
        {selected === correct ? `Correct : ${correctName} !` : `C'était ${correctName}.`}
      </Feedback>
    </div>
  );
}

export function NoteQuiz({ onRecord, onSprintComplete, progress }) {
  const [mode, setMode] = useState("free");
  const [clef, setClef] = useState("treble");
  const [difficulty, setDifficulty] = useState("easy");
  const [alterations, setAlterations] = useState("on");
  const withAccidentals = alterations === "on";
  const perNote = progress?.noteQuiz?.perNote || {};

  const controls = (
    <div className="quiz-controls">
      <Toggle
        label="Mode d'entraînement"
        options={[
          { id: "free", label: "Libre" },
          { id: "review", label: "Révision" },
          { id: "sprint", label: "Sprint 30 s" },
        ]}
        value={mode}
        onChange={setMode}
      />
      <Toggle
        label="Clé"
        options={[
          { id: "treble", label: "Clé de Sol" },
          { id: "bass", label: "Clé de Fa" },
        ]}
        value={clef}
        onChange={setClef}
      />
      <Toggle
        label="Difficulté"
        options={[
          { id: "easy", label: "Portée" },
          { id: "hard", label: "+ Lignes supp." },
        ]}
        value={difficulty}
        onChange={setDifficulty}
      />
      <Toggle
        label="Altérations"
        options={[
          { id: "off", label: "Naturelles" },
          { id: "on", label: "Dièses + bémols" },
        ]}
        value={alterations}
        onChange={setAlterations}
      />
    </div>
  );

  return (
    <div className="quiz-stack">
      {controls}
      {mode === "sprint" ? (
        <SprintQuiz
          key={`sprint-${clef}-${difficulty}-${alterations}`}
          clef={clef}
          difficulty={difficulty}
          withAccidentals={withAccidentals}
          onRecord={onRecord}
          onComplete={onSprintComplete}
        />
      ) : (
        <NoteQuizBody
          key={`${mode}-${clef}-${difficulty}-${alterations}`}
          clef={clef}
          difficulty={difficulty}
          withAccidentals={withAccidentals}
          onRecord={onRecord}
          mode={mode}
          perNote={perNote}
        />
      )}
    </div>
  );
}
