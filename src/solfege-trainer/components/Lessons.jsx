import React, { useState } from "react";
import { Staff } from "./Staff";
import { RhythmPattern } from "./RhythmPattern";
import { GuidedPath } from "./GuidedPath";
import { Toggle } from "./QuizUI";
import { RHYTHM_PATTERNS } from "../lib/rhythm";

const LESSONS = [
  {
    id: "portee",
    title: "La portée et les clés",
    summary: "Comprendre où se placent les notes.",
    points: [
      "Une portée contient 5 lignes et 4 interlignes.",
      "La clé de Sol sert aux notes aiguës, la clé de Fa aux notes graves.",
      "Chaque ligne et chaque espace porte un nom de note différent.",
    ],
    remember: "La clé donne son nom aux lignes de la portée.",
    example: <Staff clef="treble" noteIndex={32} />,
  },
  {
    id: "alterations",
    title: "Les dièses et les bémols",
    summary: "Modifier une note d’un demi-ton.",
    points: [
      "Le dièse ♯ monte la note d’un demi-ton.",
      "Le bémol ♭ descend la note d’un demi-ton.",
      "Do♯ et Ré♭ sonnent pareil, mais leur place sur la portée change.",
    ],
    remember: "L’altération se place juste avant la note qu’elle modifie.",
    example: <Staff clef="treble" noteIndex={28} accidental={1} />,
  },
  {
    id: "intervalles",
    title: "Les intervalles",
    summary: "Mesurer la distance entre deux notes.",
    points: [
      "Un intervalle mélodique se joue note après note.",
      "Un intervalle harmonique se joue avec les notes ensemble.",
      "Une octave correspond à 12 demi-tons.",
    ],
    remember: "Compte les notes traversées, puis vérifie le nombre de demi-tons.",
    example: "Do à Mi : une tierce majeure, soit 4 demi-tons.",
  },
  {
    id: "accords",
    title: "Les accords",
    summary: "Reconnaître des notes jouées ensemble.",
    points: [
      "Un accord associe au moins trois notes.",
      "L’accord majeur utilise les intervalles 0, 4 et 7 demi-tons.",
      "L’accord mineur utilise les intervalles 0, 3 et 7 demi-tons.",
    ],
    remember: "La tierce change le caractère majeur ou mineur de l’accord.",
    example: "Do, Mi et Sol forment un accord de Do majeur.",
  },
  {
    id: "rythme",
    title: "Le rythme et la mesure",
    summary: "Organiser les notes dans le temps.",
    points: [
      "Le tempo se mesure en BPM, les battements par minute.",
      "En 4/4, une mesure contient 4 temps.",
      "Une noire vaut 1 temps, une blanche 2 temps et une croche 1/2 temps.",
    ],
    remember: "Écoute le précompte pour sentir le tempo avant la mesure.",
    example: <RhythmPattern pattern={RHYTHM_PATTERNS["4/4"].easy[1]} />,
  },
];

function LessonCards() {
  const [activeId, setActiveId] = useState(LESSONS[0].id);
  const activeIndex = LESSONS.findIndex((lesson) => lesson.id === activeId);
  const active = LESSONS[activeIndex];

  const goTo = (index) => {
    if (index >= 0 && index < LESSONS.length) setActiveId(LESSONS[index].id);
  };

  return (
    <div className="lessons-layout">
      <nav className="panel lessons-nav" aria-label="Petites leçons">
        <h2 className="panel-title">Petites leçons</h2>
        <p className="lessons-intro">Cinq rappels courts pour réviser les bases avant de t’entraîner.</p>
        <div className="lessons-list">
          {LESSONS.map((lesson, index) => (
            <button
              type="button"
              key={lesson.id}
              className={`lesson-nav-button${lesson.id === activeId ? " is-selected" : ""}`}
              onClick={() => setActiveId(lesson.id)}
              aria-pressed={lesson.id === activeId}
            >
              <span className="lesson-number">{index + 1}</span>
              <span className="lesson-nav-text">
                <strong>{lesson.title}</strong>
                <small>{lesson.summary}</small>
              </span>
            </button>
          ))}
        </div>
      </nav>

      <article className="panel lesson-card" key={active.id}>
        <h2 className="lesson-title">{active.title}</h2>
        <p className="lesson-summary">{active.summary}</p>
        <ul className="lesson-points">
          {active.points.map((point) => <li key={point}>{point}</li>)}
        </ul>
        <div className="lesson-example">
          {typeof active.example === "string" ? (
            <p className="lesson-text-example">{active.example}</p>
          ) : active.example}
        </div>
        <p className="lesson-remember"><strong>À retenir :</strong> {active.remember}</p>
        <div className="lesson-pagination">
          <button
            type="button"
            className="lesson-page-button"
            onClick={() => goTo(activeIndex - 1)}
            disabled={activeIndex === 0}
          >
            Leçon précédente
          </button>
          <button
            type="button"
            className="lesson-page-button"
            onClick={() => goTo(activeIndex + 1)}
            disabled={activeIndex === LESSONS.length - 1}
          >
            Leçon suivante
          </button>
        </div>
      </article>
    </div>
  );
}

export function Lessons({ progress, onRecord, onCompleteLesson }) {
  const [view, setView] = useState("parcours");

  return (
    <div className="quiz-stack">
      <div className="lessons-view-toggle">
        <Toggle
          label="Format des leçons"
          options={[
            { id: "parcours", label: "Parcours guidé" },
            { id: "fiches", label: "Fiches de révision" },
          ]}
          value={view}
          onChange={setView}
        />
      </div>
      {view === "parcours" ? (
        <GuidedPath
          progress={progress}
          onRecord={onRecord}
          onCompleteLesson={onCompleteLesson}
        />
      ) : (
        <LessonCards />
      )}
    </div>
  );
}
