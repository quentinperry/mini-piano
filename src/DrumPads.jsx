import React from "react";

// Batterie : des pads à la place des touches, assez larges pour les doigts.
// Mêmes rappels que Piano : un pad se comporte comme une touche.
export function DrumPads({ pads, activeIds, onNoteOn, onNoteOff }) {
  return (
    <div className="piano">
      <div className="piano-felt" aria-hidden="true" />
      <div className="drum-pads" onContextMenu={(e) => e.preventDefault()}>
        {pads.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`drum-pad${activeIds.has(p.id) ? " is-active" : ""}`}
            onPointerDown={(e) => {
              e.preventDefault();
              onNoteOn(p, "pointer");
            }}
            onPointerLeave={() => onNoteOff(p.id, "pointer")}
          >
            <span>{p.label}</span>
            <span className="key-bind" aria-hidden="true">{p.keyLabel}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
