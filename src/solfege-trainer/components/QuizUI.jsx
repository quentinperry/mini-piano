import React from "react";

export function ScoreBar({ streak, session }) {
  const accuracy = session.attempts
    ? Math.round((100 * session.correct) / session.attempts)
    : null;

  return (
    <div className="score-bar" aria-live="polite">
      <div className="score-streak">
        <span className="score-value">{streak}</span>
        <span className="score-label">Série en cours</span>
      </div>
      <span className="score-accuracy">
        {accuracy === null
          ? "Précision session : en attente"
          : `Précision session : ${accuracy} %`}
      </span>
    </div>
  );
}

export function ChoiceGrid({
  options,
  selected,
  correct,
  onChoose,
  className = "",
  variant = "default",
}) {
  const stateFor = (option) => {
    if (selected === null) return "";
    if (option.id === correct) return "is-correct";
    if (option.id === selected) return "is-wrong";
    return "is-muted";
  };

  const renderButton = (option, style) => {
    const pianoClass = variant === "piano"
      ? option.isBlack
        ? " piano-black-key"
        : " piano-white-key"
      : "";
    const content = variant === "piano"
      ? option.isBlack
        ? <span className="piano-black-label">{option.shortLabel || option.label}</span>
        : <span className="piano-key-label">{option.label}</span>
      : option.label;

    return (
      <button
        type="button"
        key={option.id}
        onClick={() => onChoose(option.id)}
        disabled={selected !== null}
        className={`choice-button${pianoClass} ${stateFor(option)}`.trim()}
        style={style}
        aria-label={option.label}
      >
        {content}
      </button>
    );
  };

  if (variant === "piano") {
    const whites = options.filter((option) => !option.isBlack);
    const blacks = options.filter((option) => option.isBlack);
    const whiteWidth = 100 / whites.length;
    const blackWidth = whiteWidth * 0.62;

    return (
      <div className="answer-piano">
        <div className="answer-felt" aria-hidden="true" />
        <div className={`piano-choice-keys ${className}`.trim()} role="group" aria-label="Clavier de réponses">
          <div className="piano-white-keys">
            {whites.map((option) => renderButton(option))}
          </div>
          {blacks.map((option) => renderButton(option, {
            left: `${(option.whiteBefore + 1) * whiteWidth - blackWidth / 2}%`,
            width: `${blackWidth}%`,
          }))}
        </div>
      </div>
    );
  }

  return (
    <div className={`choice-grid ${className}`.trim()} role="group" aria-label="Réponses">
      {options.map((option) => renderButton(option))}
    </div>
  );
}

export function Feedback({ show, ok, children }) {
  if (!show) return null;
  return (
    <div className={`feedback ${ok ? "is-ok" : "is-wrong"}`} role="status">
      {children}
    </div>
  );
}

export function ListenButton({ onClick, primary = false, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`listen-button${primary ? " is-primary" : ""}`}
    >
      {children}
    </button>
  );
}

export function Toggle({ options, value, onChange, label = "Options" }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          type="button"
          key={o.id}
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={value === o.id ? "is-selected" : ""}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
