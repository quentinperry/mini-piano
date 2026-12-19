import React, { useEffect, useState } from "react";
import { NoteQuiz } from "./components/NoteQuiz";
import { IntervalQuiz } from "./components/IntervalQuiz";
import { ChordQuiz } from "./components/ChordQuiz";
import { RhythmQuiz } from "./components/RhythmQuiz";
import { Lessons } from "./components/Lessons";
import { Progress } from "./components/Progress";
import { Logo } from "./components/Logo";
import IOSAudioPreference from "../IOSAudioPreference";
import { loadProgress, saveProgress, emptyProgress } from "./lib/storage";
import "./styles.css";

const TABS = [
  { id: "notes", label: "Lecture" },
  { id: "intervalles", label: "Intervalles" },
  { id: "accords", label: "Accords" },
  { id: "rythme", label: "Rythme" },
  { id: "lecons", label: "Leçons" },
  { id: "progres", label: "Progrès" },
];

export default function App() {
  const [tab, setTab] = useState("notes");
  const [progress, setProgress] = useState(loadProgress);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  const record = (module, key, ok, streak) => {
    setProgress((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      const m = next[module] || emptyProgress()[module];
      next[module] = m;
      m.attempts += 1;
      if (ok) m.correct += 1;
      m.bestStreak = Math.max(m.bestStreak || 0, streak);
      const bucket = module === "noteQuiz" ? "perNote" : "perType";
      if (!m[bucket]) m[bucket] = {};
      const cell = m[bucket][key] || { attempts: 0, correct: 0 };
      cell.attempts += 1;
      if (ok) cell.correct += 1;
      m[bucket][key] = cell;
      return next;
    });
  };

  const completeLesson = (lessonId) => {
    setProgress((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      const lessons = next.lessons || { completed: [] };
      const completed = Array.isArray(lessons.completed) ? lessons.completed : [];
      if (!completed.includes(lessonId)) completed.push(lessonId);
      next.lessons = { ...lessons, completed };
      return next;
    });
  };

  const recordSprint = (result) => {
    setProgress((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      const records = {
        sprintBest: 0,
        sprintBestPerMinute: 0,
        sprintSessions: 0,
        ...next.records,
      };
      records.sprintSessions += 1;
      records.sprintBest = Math.max(records.sprintBest, result.correct);
      records.sprintBestPerMinute = Math.max(records.sprintBestPerMinute, result.notesPerMinute);
      next.records = records;
      return next;
    });
  };

  return (
    <div className="solfege-app">
      <div className="app-shell">
        <header className="topbar">
          <div className="brand">
            <Logo size={36} />
            <div className="brand-text">
              <h1>Solfège Trainer</h1>
              <span className="brand-tag">lecture, oreille, rythme et accords</span>
            </div>
          </div>
          <div className="save-pill" role="status">
            <span className="save-dot" aria-hidden="true" />
            Sauvegarde locale
          </div>
        </header>

        <IOSAudioPreference />

        <nav className="segmented app-tabs" aria-label="Modules d'entraînement">
          {TABS.map((t) => (
            <button
              type="button"
              key={t.id}
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? "page" : undefined}
              className={tab === t.id ? "is-selected" : ""}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <main className="app-main">
          {tab === "notes" && (
            <NoteQuiz
              onRecord={record}
              onSprintComplete={recordSprint}
              progress={progress}
            />
          )}
          {tab === "intervalles" && <IntervalQuiz onRecord={record} />}
          {tab === "accords" && <ChordQuiz onRecord={record} />}
          {tab === "rythme" && <RhythmQuiz onRecord={record} />}
          {tab === "lecons" && (
            <Lessons
              progress={progress}
              onRecord={record}
              onCompleteLesson={completeLesson}
            />
          )}
          {tab === "progres" && (
            <Progress progress={progress} onReset={() => setProgress(emptyProgress())} />
          )}
        </main>
      </div>
    </div>
  );
}
