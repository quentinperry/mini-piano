import React, { useRef, useState } from "react";
import { Staff } from "./Staff";
import { ChoiceGrid, Feedback } from "./QuizUI";
import { midiOf, pitchClassOf, noteNameOf, noteChoiceNameOf } from "../lib/theory";
import { NATURAL_OPTIONS } from "../lib/noteOptions";
import { playNote } from "../lib/audio";
import {
  GUIDED_STEPS,
  QUESTIONS_PER_LESSON,
  PASSING_SCORE,
  randomGuidedQuestion,
} from "../lib/guided";

const EMPTY_SESSION = { attempts: 0, correct: 0, streak: 0 };

export function GuidedPath({ progress, onRecord, onCompleteLesson }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [question, setQuestion] = useState(() => randomGuidedQuestion(GUIDED_STEPS[0]));
  const [selected, setSelected] = useState(null);
  const [session, setSession] = useState(EMPTY_SESSION);
  const [finished, setFinished] = useState(false);
  const lockedRef = useRef(false);

  const active = GUIDED_STEPS[activeIndex];
  const completed = progress?.lessons?.completed || [];
  const correct = pitchClassOf(question.index, question.accidental);
  const correctName = noteChoiceNameOf(question.index, question.accidental);
  const passed = session.correct >= PASSING_SCORE;

  const loadStep = (index) => {
    lockedRef.current = false;
    setActiveIndex(index);
    setQuestion(randomGuidedQuestion(GUIDED_STEPS[index]));
    setSelected(null);
    setSession(EMPTY_SESSION);
    setFinished(false);
  };

  const nextQuestion = () => {
    lockedRef.current = false;
    setSelected(null);
    setQuestion(randomGuidedQuestion(active));
  };

  const choose = (choice) => {
    if (lockedRef.current || finished) return;
    lockedRef.current = true;
    const ok = choice === correct;
    const streak = ok ? session.streak + 1 : 0;
    const nextSession = {
      attempts: session.attempts + 1,
      correct: session.correct + (ok ? 1 : 0),
      streak,
    };
    setSession(nextSession);
    setSelected(choice);
    playNote(midiOf(question.index, question.accidental), 0, 0.6);
    onRecord("noteQuiz", noteNameOf(question.index, question.accidental), ok, streak);

    if (nextSession.attempts >= QUESTIONS_PER_LESSON) {
      setFinished(true);
      if (nextSession.correct >= PASSING_SCORE) onCompleteLesson(active.id);
    }
  };

  return (
    <div className="guided-layout">
      <nav className="panel lessons-nav guided-nav" aria-label="Parcours guidé">
        <h2 className="panel-title">Parcours guidé</h2>
        <p className="guided-progress-label">
          {completed.length} sur {GUIDED_STEPS.length} leçons validées
        </p>
        <div className="lessons-list">
          {GUIDED_STEPS.map((step, index) => {
            const isCompleted = completed.includes(step.id);
            return (
              <button
                type="button"
                key={step.id}
                className={`lesson-nav-button${index === activeIndex ? " is-selected" : ""}`}
                onClick={() => loadStep(index)}
                aria-pressed={index === activeIndex}
                aria-label={`${step.title}${isCompleted ? ", leçon validée" : ""}`}
              >
                <span className="lesson-number">{isCompleted ? "✓" : index + 1}</span>
                <span className="lesson-nav-text">
                  <strong>{step.title}</strong>
                  <small>{isCompleted ? "Leçon validée" : step.description}</small>
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <section className="panel guided-card">
        <div className="guided-step-meta">
          <span>Leçon {activeIndex + 1} sur {GUIDED_STEPS.length}</span>
          <span>{session.attempts} / {QUESTIONS_PER_LESSON} questions</span>
        </div>
        <div className="guided-progress" aria-hidden="true">
          {Array.from({ length: QUESTIONS_PER_LESSON }, (_, index) => (
            <span
              key={index}
              className={index < session.attempts ? "is-done" : index === session.attempts ? "is-current" : ""}
            />
          ))}
        </div>

        {finished ? (
          <div className="guided-result" role="status">
            <h2 className="lesson-title">{passed ? "Leçon validée" : "Encore un essai"}</h2>
            <p className="guided-result-score">{session.correct} / {QUESTIONS_PER_LESSON}</p>
            <p className="lesson-summary">
              {passed
                ? "Ce repère est enregistré dans ta progression."
                : `Il faut au moins ${PASSING_SCORE} bonnes réponses pour valider la leçon.`}
            </p>
            <div className="guided-result-actions">
              <button type="button" className="listen-button" onClick={() => loadStep(activeIndex)}>
                Recommencer
              </button>
              {passed && activeIndex < GUIDED_STEPS.length - 1 && (
                <button
                  type="button"
                  className="listen-button is-primary"
                  onClick={() => loadStep(activeIndex + 1)}
                >
                  Leçon suivante
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div>
              <h2 className="lesson-title">{active.title}</h2>
              <p className="lesson-summary">{active.description}</p>
            </div>
            <p className="lesson-remember"><strong>Repère :</strong> {active.tip}</p>
            <div className="guided-staff">
              <Staff clef={active.clef} noteIndex={question.index} accidental={question.accidental} />
            </div>
            <ChoiceGrid
              options={NATURAL_OPTIONS}
              selected={selected}
              correct={correct}
              onChoose={choose}
              className="note-choices"
              variant="piano"
            />
            <Feedback show={selected !== null} ok={selected === correct}>
              {selected === correct ? `Correct : ${correctName} !` : `C’était ${correctName}.`}
            </Feedback>
            {selected !== null && (
              <div className="guided-actions">
                <button type="button" className="listen-button is-primary" onClick={nextQuestion}>
                  Question suivante
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
