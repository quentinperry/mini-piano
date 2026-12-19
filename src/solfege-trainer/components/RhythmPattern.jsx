import React from "react";
import { REST_QUARTER, REST_EIGHTH } from "../lib/glyphs";

const START_X = 70;
const WIDTH = 230;
const LINE_Y = 66;
const STEM_TOP = 28;
const REST_SCALE = 0.05;

export function RhythmPattern({ pattern }) {
  const step = WIDTH / pattern.beats;
  const xFor = (beat) => START_X + beat * step;
  const events = pattern.events;
  const rests = pattern.rests || [];

  return (
    <svg viewBox="0 0 320 112" className="rhythm-pattern" aria-hidden="true">
      <line x1="50" y1={LINE_Y} x2="300" y2={LINE_Y} className="rhythm-staff-line" />
      <line x1="50" y1="34" x2="50" y2="78" className="rhythm-barline" />
      <line x1="300" y1="34" x2="300" y2="78" className="rhythm-barline" />
      <text x="30" y="52" className="rhythm-meter">{pattern.beats}</text>
      <text x="30" y="74" className="rhythm-meter">4</text>
      {Array.from({ length: pattern.beats }, (_, index) => (
        <text key={index} x={xFor(index + 0.5)} y="101" className="rhythm-beat-number">
          {index + 1}
        </text>
      ))}

      {rests.map((rest, index) => {
        const x = xFor(rest.beat);
        const eighth = rest.duration === 0.5;
        return (
          <path
            key={`${rest.beat}-${index}`}
            d={eighth ? REST_EIGHTH : REST_QUARTER}
            transform={`translate(${x - (eighth ? 6 : 7)} ${LINE_Y}) scale(${REST_SCALE} ${-REST_SCALE})`}
            className="rhythm-rest"
          />
        );
      })}

      {events.map((event, index) => {
        const x = xFor(event.beat);
        const stemX = x + 5;
        const hollow = event.duration >= 2;
        const whole = event.duration >= 4;
        const eighth = event.duration === 0.5;
        const previous = events[index - 1];
        const next = events[index + 1];
        const beamPrevious = eighth && previous && previous.duration === 0.5
          && Math.floor(event.beat) === Math.floor(previous.beat)
          && event.beat === previous.beat + 0.5;
        const beamNext = eighth && next && next.duration === 0.5
          && Math.floor(event.beat) === Math.floor(next.beat)
          && next.beat === event.beat + 0.5;

        return (
          <g key={`${event.beat}-${index}`}>
            <ellipse
              cx={x}
              cy={LINE_Y}
              rx="6"
              ry="4.2"
              fill={hollow ? "none" : "currentColor"}
              stroke="currentColor"
              strokeWidth={hollow ? 2 : 0}
            />
            {!whole && (
              <line x1={stemX} y1={LINE_Y - 2} x2={stemX} y2={STEM_TOP} className="rhythm-stem" />
            )}
            {event.duration === 1.5 && <circle cx={x + 12} cy={LINE_Y} r="2" fill="currentColor" />}
            {beamNext && (
              <line
                x1={stemX}
                y1={STEM_TOP}
                x2={xFor(next.beat) + 5}
                y2={STEM_TOP}
                className="rhythm-beam"
              />
            )}
            {eighth && !beamPrevious && !beamNext && (
              <path
                d={`M ${stemX} ${STEM_TOP} Q ${stemX + 14} ${STEM_TOP + 8} ${stemX + 7} ${STEM_TOP + 18}`}
                className="rhythm-flag"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
