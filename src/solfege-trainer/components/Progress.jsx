import React, { useState } from "react";
import { GUIDED_STEPS } from "../lib/guided";

const pct = (correct, attempts) => (attempts ? Math.round((100 * correct) / attempts) : null);
const barColor = (p) => (p >= 80 ? "var(--ok)" : p >= 60 ? "var(--warn)" : "var(--accent)");

function ModuleCard({ title, data }) {
  const accuracy = pct(data.correct, data.attempts);
  return (
    <section className="panel module-card">
      <h3 className="panel-title">{title}</h3>
      <p className="module-accuracy">{accuracy === null ? "N/A" : `${accuracy} %`}</p>
      <p className="module-meta">
        {data.attempts} question{data.attempts > 1 ? "s" : ""}, {data.correct} bonne
        {data.correct > 1 ? "s" : ""} réponse{data.correct > 1 ? "s" : ""}
      </p>
      <p className="module-streak">Meilleure série : {data.bestStreak}</p>
    </section>
  );
}

function BarList({ title, data }) {
  const rows = Object.entries(data.perType || {})
    .filter(([, v]) => v.attempts > 0)
    .map(([name, v]) => ({ name, pct: pct(v.correct, v.attempts), attempts: v.attempts }))
    .sort((a, b) => a.pct - b.pct);

  return (
    <section className="panel bar-list">
      <h3 className="panel-title">{title}</h3>
      {rows.length === 0 && <p className="empty-copy">Pas encore de données.</p>}
      {rows.map((r) => (
        <div key={r.name} className="bar-row">
          <div className="bar-head">
            <span>{r.name}</span>
            <span>
              {r.pct} % ({r.attempts})
            </span>
          </div>
          <div className="bar-track">
            <div
              className="bar-fill"
              style={{ width: `${r.pct}%`, backgroundColor: barColor(r.pct) }}
            />
          </div>
        </div>
      ))}
    </section>
  );
}

function NoteChart({ data }) {
  const width = Math.max(320, data.length * 56);
  const height = 256;
  const margin = { top: 24, right: 16, bottom: 40, left: 44 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const slot = plotWidth / data.length;
  const barWidth = Math.min(40, slot * 0.64);
  const summary = data.map((entry) => `${entry.name} ${entry.precision} pour cent`).join(", ");

  return (
    <div className="chart-wrap note-chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ minWidth: `${width}px` }}
        role="img"
        aria-label={`Précision par note : ${summary}`}
      >
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = margin.top + plotHeight - (tick / 100) * plotHeight;
          return (
            <g key={tick}>
              <line
                x1={margin.left}
                x2={width - margin.right}
                y1={y}
                y2={y}
                className="note-chart-grid"
              />
              <text x={margin.left - 10} y={y + 4} textAnchor="end" className="note-chart-tick">
                {tick} %
              </text>
            </g>
          );
        })}
        {data.map((entry, index) => {
          const x = margin.left + index * slot + (slot - barWidth) / 2;
          const barHeight = (entry.precision / 100) * plotHeight;
          const y = margin.top + plotHeight - barHeight;
          return (
            <g key={entry.name}>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barHeight}
                rx={6}
                fill={barColor(entry.precision)}
              />
              <text
                x={x + barWidth / 2}
                y={Math.max(14, y - 8)}
                textAnchor="middle"
                className="note-chart-value"
              >
                {entry.precision} %
              </text>
              <text
                x={x + barWidth / 2}
                y={height - 14}
                textAnchor="middle"
                className="note-chart-label"
              >
                {entry.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function Progress({ progress, onReset }) {
  const [confirmReset, setConfirmReset] = useState(false);
  const total = Object.values(progress).reduce(
    (acc, module) => acc + (Number.isFinite(module?.attempts) ? module.attempts : 0),
    0
  );
  const completedLessons = progress.lessons?.completed?.length || 0;
  const records = progress.records || { sprintBest: 0, sprintBestPerMinute: 0, sprintSessions: 0 };
  const hasJourney = completedLessons > 0 || records.sprintSessions > 0;
  const noteData = Object.entries(progress.noteQuiz.perNote || {})
    .filter(([, v]) => v.attempts > 0)
    .map(([name, v]) => ({ name, precision: pct(v.correct, v.attempts) }));

  if (total === 0 && !hasJourney) {
    return (
      <div className="panel empty-state" role="status">
        Aucune donnée pour l'instant. Réponds à quelques questions dans les modules Lecture,
        Intervalles, Accords ou Rythme : ta progression s'enregistre automatiquement sur cet appareil.
      </div>
    );
  }

  return (
    <div className="quiz-stack">
      <section className="panel journey-panel" aria-label="Parcours et records">
        <div className="journey-copy">
          <h3 className="panel-title">Ton parcours</h3>
          <p>
            {completedLessons} leçon{completedLessons > 1 ? "s" : ""} validée
            {completedLessons > 1 ? "s" : ""} sur {GUIDED_STEPS.length}
          </p>
        </div>
        <div className="journey-stat">
          <strong>{records.sprintBest}</strong>
          <span>meilleur sprint sur 30 s</span>
        </div>
        <div className="journey-stat">
          <strong>{records.sprintBestPerMinute}</strong>
          <span>notes justes / minute</span>
        </div>
        <div className="journey-progress" aria-hidden="true">
          <div style={{ width: `${(100 * completedLessons) / GUIDED_STEPS.length}%` }} />
        </div>
      </section>

      <div className="module-grid">
        <ModuleCard title="Lecture de notes" data={progress.noteQuiz} />
        <ModuleCard title="Intervalles" data={progress.intervals} />
        <ModuleCard title="Accords" data={progress.chords} />
        <ModuleCard title="Rythme" data={progress.rhythm} />
      </div>

      {noteData.length > 0 && (
        <section className="panel chart-panel">
          <h3 className="panel-title chart-title">Précision par note</h3>
          <NoteChart data={noteData} />
          <ul className="sr-only">
            {noteData.map((entry) => (
              <li key={entry.name}>{entry.name} : {entry.precision} pour cent</li>
            ))}
          </ul>
        </section>
      )}

      <div className="bar-grid">
        <BarList title="Précision par intervalle" data={progress.intervals} />
        <BarList title="Précision par accord" data={progress.chords} />
        <BarList title="Précision par rythme" data={progress.rhythm} />
      </div>

      {confirmReset ? (
        <div className="reset-confirm" role="group" aria-labelledby="reset-confirm-title">
          <p id="reset-confirm-title">
            Effacer toutes les réponses, les leçons validées et les records ?
          </p>
          <div className="reset-confirm-actions">
            <button
              type="button"
              className="reset-cancel"
              onClick={() => setConfirmReset(false)}
              autoFocus
            >
              Annuler
            </button>
            <button
              type="button"
              className="reset-accept"
              onClick={() => {
                onReset();
                setConfirmReset(false);
              }}
            >
              Oui, tout effacer
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirmReset(true)} className="reset-button">
          Réinitialiser la progression
        </button>
      )}
    </div>
  );
}
