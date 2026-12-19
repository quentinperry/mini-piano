import React from "react";
import { G_CLEF, F_CLEF, NOTEHEAD, ACCIDENTAL_SHARP, ACCIDENTAL_FLAT } from "../lib/glyphs";
import { CLEF_BASE } from "../lib/theory";

// Géométrie de la portée, en pixels. 1 interligne = 18 px.
const SPACE = 18;
const STAFF_TOP = 110;
const BOTTOM = STAFF_TOP + 4 * SPACE;
const VIEW_W = 340;
const VIEW_H = 292;
const CLEF_X = 30;
const NOTE_X = 210;
const GLYPH_SCALE = SPACE / 250;
const HEAD_W = 1.18 * SPACE;
const STEM = 63;

export function Staff({ clef = "treble", noteIndex, accidental = 0 }) {
  const base = CLEF_BASE[clef];
  const half = SPACE / 2;
  const y = BOTTOM - (noteIndex - base) * half;

  const lines = [0, 1, 2, 3, 4].map((i) => STAFF_TOP + i * SPACE);
  const lineIndices = [0, 1, 2, 3, 4].map((i) => base + (4 - i) * 2);

  const ledgers = [];
  const topLine = lineIndices[0];
  const bottomLine = lineIndices[4];
  if (noteIndex < bottomLine) {
    for (let k = bottomLine - 2; k >= noteIndex; k -= 2) ledgers.push(k);
  }
  if (noteIndex > topLine) {
    for (let k = topLine + 2; k <= noteIndex; k += 2) ledgers.push(k);
  }

  const stemUp = noteIndex <= base + 4;
  const headLeft = NOTE_X - HEAD_W / 2;
  const stemX = stemUp ? headLeft + HEAD_W : headLeft;
  const clefY = clef === "treble" ? STAFF_TOP + 3 * SPACE : STAFF_TOP + SPACE;
  const accidentalPath = accidental > 0
    ? ACCIDENTAL_SHARP
    : accidental < 0
      ? ACCIDENTAL_FLAT
      : null;
  const accidentalX = headLeft - (accidental > 0 ? 25 : 23);
  const clefLabel = clef === "treble" ? "Sol" : "Fa";
  const accidentalLabel = accidental > 0 ? "dièse" : accidental < 0 ? "bémol" : null;
  const staffLabel = `Portée en clé de ${clefLabel}${accidentalLabel ? `, avec un ${accidentalLabel}` : ""}`;

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="staff-svg"
      role="img"
      aria-label={staffLabel}
    >
      <rect width={VIEW_W} height={VIEW_H} rx="12" className="staff-paper" />
      {lines.map((ly, i) => (
        <line
          key={i}
          x1="22"
          y1={ly}
          x2="318"
          y2={ly}
          className="staff-line"
          strokeWidth="1.6"
        />
      ))}
      <path
        d={clef === "treble" ? G_CLEF : F_CLEF}
        transform={`translate(${CLEF_X} ${clefY}) scale(${GLYPH_SCALE} ${-GLYPH_SCALE})`}
        className="staff-clef"
      />
      {ledgers.map((k) => (
        <line
          key={k}
          x1={NOTE_X - 20}
          y1={BOTTOM - (k - base) * half}
          x2={NOTE_X + 20}
          y2={BOTTOM - (k - base) * half}
          className="staff-line"
          strokeWidth="1.8"
        />
      ))}
      {accidentalPath && (
        <path
          d={accidentalPath}
          transform={`translate(${accidentalX} ${y}) scale(${GLYPH_SCALE} ${-GLYPH_SCALE})`}
          className="staff-accidental"
        />
      )}
      <line
        x1={stemX}
        y1={stemUp ? y - 2 : y + 2}
        x2={stemX}
        y2={stemUp ? y - STEM : y + STEM}
        className="staff-stem"
        strokeWidth="2.4"
      />
      <path
        d={NOTEHEAD}
        transform={`translate(${headLeft} ${y}) scale(${GLYPH_SCALE} ${-GLYPH_SCALE})`}
        className="staff-note"
      />
    </svg>
  );
}
